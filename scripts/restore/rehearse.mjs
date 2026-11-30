import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  rmSync,
  cpSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { setTimeout } from "node:timers/promises";
import { sql, hash } from "../backup/common.mjs";

const engine = process.env.CONTAINER_ENGINE ?? "podman";
assert.ok(["podman", "docker"].includes(engine));
const root = mkdtempSync(join(tmpdir(), "buildtrail-recovery-"));
const names = [];
const start = Date.now();
function engineRun(args) {
  const result = spawnSync(engine, args, { encoding: "utf8" });
  assert.equal(result.status, 0, "Disposable container operation failed");
  return result.stdout;
}
async function cluster() {
  const name = `buildtrail-recovery-${randomUUID()}`;
  engineRun([
    "run",
    "--rm",
    "-d",
    "--name",
    name,
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "docker.io/library/postgres@sha256:74935e72241653ca55e0414067e6d8763aceb8a810eb51b452253ec3dcfc4336",
  ]);
  names.push(name);
  for (let i = 0; i < 120; i++) {
    if (
      spawnSync(engine, ["exec", name, "pg_isready", "-U", "postgres"], {
        stdio: "ignore",
      }).status === 0
    )
      return { container: name, database: "postgres" };
    await setTimeout(250);
  }
  throw new Error("Disposable DB unavailable");
}
function runScript(script, args, expected = 0) {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: "utf8",
  });
  assert.equal(
    result.status,
    expected,
    `Expected ${script} exit ${expected}, got ${result.status}`,
  );
}
try {
  const source = await cluster();
  const target = await cluster();
  const corruptTarget = await cluster();
  const migrations = readdirSync("database/migrations/core")
    .filter((f) => f.endsWith(".sql"))
    .sort();
  sql(
    source,
    migrations
      .map(
        (f) =>
          readFileSync(`database/migrations/core/${f}`, "utf8") +
          "\n;\n\\connect\n",
      )
      .join(""),
  );
  const bytes = Buffer.alloc(32, "x");
  const fixture = readFileSync(
    "database/supabase/tests/database/fixtures/content.inc",
    "utf8",
  ).replaceAll("repeat('e',64)", `'${hash(bytes)}'`);
  sql(
    source,
    `begin; ${fixture} commit; insert into private.app_users(id) values ('90000000-0000-4000-8000-000000000001'); insert into public.user_preferences(user_id,theme,revision) values ('90000000-0000-4000-8000-000000000001','dark',7);`,
  );
  const assets = join(root, "source-assets");
  mkdirSync(assets);
  const paths = JSON.parse(
    sql(source, "select json_agg(storage_path) from public.asset_versions;"),
  );
  for (const path of paths) {
    mkdirSync(dirname(join(assets, path)), { recursive: true });
    writeFileSync(join(assets, path), bytes);
  }
  const backup = join(root, "backup");
  const backupArgs = [
    "--container",
    source.container,
    "--database",
    "postgres",
    "--quiesced",
    "yes",
    "--assets",
    assets,
    "--output",
    backup,
    "--commit",
    "0".repeat(40),
  ];
  runScript("scripts/backup/create.mjs", backupArgs);
  const gpgHome = join(root, "gpg");
  mkdirSync(gpgHome, { mode: 0o700 });
  const passfile = join(root, "rehearsal-passphrase");
  writeFileSync(passfile, randomUUID(), { mode: 0o600 });
  const tar = spawnSync("tar", ["-C", root, "-cf", "-", "backup"], {
    maxBuffer: 256 * 1024 * 1024,
  });
  assert.equal(tar.status, 0);
  const gpgArgs = [
    "--homedir",
    gpgHome,
    "--batch",
    "--pinentry-mode",
    "loopback",
    "--passphrase-file",
    passfile,
  ];
  const encrypted = spawnSync(
    "gpg",
    [...gpgArgs, "--symmetric", "--cipher-algo", "AES256", "--output", "-"],
    { input: tar.stdout, maxBuffer: 256 * 1024 * 1024 },
  );
  assert.equal(encrypted.status, 0, "Encryption failed");
  const decrypted = spawnSync(
    "gpg",
    [...gpgArgs, "--decrypt", "--output", "-"],
    { input: encrypted.stdout, maxBuffer: 256 * 1024 * 1024 },
  );
  assert.equal(decrypted.status, 0, "Decryption failed");
  assert.deepEqual(decrypted.stdout, tar.stdout);
  rmSync(passfile);
  const restoreArgs = (target, input, destination) => [
    "--container",
    target.container,
    "--database",
    "postgres",
    "--standalone-only",
    "yes",
    "--input",
    input,
    "--assets",
    destination,
  ];
  const bad = join(root, "bad");
  cpSync(backup, bad, { recursive: true });
  writeFileSync(join(bad, "assets", paths[0]), "corrupt");
  runScript(
    "scripts/restore/restore.mjs",
    restoreArgs(corruptTarget, bad, join(root, "bad-assets")),
    1,
  );
  assert.equal(
    sql(corruptTarget, "select to_regclass('private.app_users') is null;"),
    "t",
  );
  assert.equal(
    sql(
      corruptTarget,
      "select count(*) from pg_roles where rolname='buildtrail_user';",
    ),
    "0",
  );
  cpSync(backup, bad, { recursive: true, force: true });
  writeFileSync(join(bad, "database.dump"), "corrupt");
  runScript(
    "scripts/restore/restore.mjs",
    restoreArgs(corruptTarget, bad, join(root, "bad-assets")),
    1,
  );
  const restored = join(root, "restored-assets");
  runScript(
    "scripts/restore/restore.mjs",
    restoreArgs(target, backup, restored),
  );
  for (const path of paths)
    assert.deepEqual(readFileSync(join(restored, path)), bytes);
  const snapshot = `select jsonb_build_object('users',(select jsonb_agg(to_jsonb(x)) from private.app_users x),'preferences',(select jsonb_agg(to_jsonb(x)) from public.user_preferences x),'versions',(select jsonb_agg(to_jsonb(x) order by id) from public.course_versions x),'assets',(select jsonb_agg(to_jsonb(x) order by storage_path) from public.asset_versions x));`;
  assert.equal(sql(target, snapshot), sql(source, snapshot));
  const security = `select jsonb_agg(to_jsonb(x) order by schema,name) from (select n.nspname schema,c.relname name,c.relrowsecurity,c.relforcerowsecurity,coalesce(c.relacl,acldefault('r',c.relowner)) relacl,pg_get_userbyid(c.relowner) owner from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname in ('private','public') and c.relkind='r') x;`;
  assert.equal(sql(target, security), sql(source, security));
  const policies =
    "select jsonb_agg(to_jsonb(x) order by schemaname,tablename,policyname) from pg_policies x;";
  assert.equal(sql(target, policies), sql(source, policies));
  const roles =
    "select jsonb_agg(to_jsonb(x) order by rolname) from (select rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls from pg_roles where rolname !~ '^pg_') x;";
  assert.equal(sql(target, roles), sql(source, roles));
  sql(
    target,
    "set role buildtrail_reader; do $$ begin assert (select count(*) from public.courses)=1; begin update public.courses set visibility='withdrawn'; raise exception 'write accepted'; exception when insufficient_privilege then null; end; end $$;",
  );
  runScript(
    "scripts/restore/restore.mjs",
    restoreArgs(target, backup, join(root, "another-assets")),
    1,
  );
  rmSync(join(assets, paths[0]));
  symlinkSync(join(assets, paths[1]), join(assets, paths[0]));
  runScript(
    "scripts/backup/create.mjs",
    backupArgs.map((v) => (v === backup ? join(root, "symlink-backup") : v)),
    1,
  );
  console.log(
    `PASS: encrypted archive round trip, database UUIDs/preferences/content, file hashes, owners/ACL/RLS metadata, reader denial, asset/dump corruption refusal before mutations, nonempty target refusal, symlink refusal. ${((Date.now() - start) / 1000).toFixed(1)} seconds. Standalone PostgreSQL only.`,
  );
} finally {
  for (const name of names) engineRun(["rm", "-f", name]);
  rmSync(root, { recursive: true, force: true });
}
