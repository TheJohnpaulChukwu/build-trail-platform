import { readFileSync, mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve, join, dirname } from "node:path";
import {
  options,
  command,
  sql,
  verifiedFile,
  safeFile,
  fail,
} from "../backup/common.mjs";

try {
  process.umask(0o077);
  const config = options();
  // No destructive clean/drop mode. Managed provider restore needs its own reviewed procedure.
  if (
    !config.container ||
    config["standalone-only"] !== "yes" ||
    !config.input ||
    !config.assets
  )
    throw new Error(
      "Only explicitly named disposable standalone containers are supported",
    );
  const input = resolve(config.input);
  const manifest = JSON.parse(
    readFileSync(safeFile(input, "manifest.json"), "utf8"),
  );
  if (manifest.format !== 1 || !Array.isArray(manifest.files))
    throw new Error("Unsupported manifest");
  const entries = new Map();
  for (const entry of manifest.files) {
    if (
      entries.has(entry.path) ||
      (!["database.dump", "roles.sql"].includes(entry.path) &&
        !entry.path.startsWith("assets/"))
    )
      throw new Error("Invalid manifest entry");
    verifiedFile(input, entry); // Verify every byte before creating roles or restoring any DB data.
    entries.set(entry.path, entry);
  }
  if (
    !entries.has("database.dump") ||
    !entries.has("roles.sql") ||
    existsSync(config.assets)
  )
    throw new Error("Require complete backup and a new asset destination");
  if (
    sql(
      config,
      "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname not in ('pg_catalog','information_schema') and n.nspname not like 'pg_toast%';",
    ) !== "0"
  )
    throw new Error("Restore database must be empty");
  if (
    sql(
      config,
      "select count(*) from pg_roles where rolname !~ '^pg_' and rolname <> 'postgres';",
    ) !== "0"
  )
    throw new Error("Restore cluster must have no application roles");
  command(
    config,
    "psql",
    ["-X", "-v", "ON_ERROR_STOP=1", "-d", config.database],
    verifiedFile(input, entries.get("roles.sql"))
      .toString()
      .replace(/^CREATE ROLE postgres;\r?$/m, ""),
  );
  command(
    config,
    "pg_restore",
    ["--exit-on-error", "--single-transaction", "-d", config.database],
    verifiedFile(input, entries.get("database.dump")),
  );
  const assets = JSON.parse(
    sql(
      config,
      "select coalesce(json_agg(row_to_json(a)), '[]'::json) from (select storage_path as path, bytes, sha256 from public.asset_versions order by storage_path) a;",
    ),
  );
  for (const asset of assets) {
    const entry = entries.get(`assets/${asset.path}`);
    if (
      !entry ||
      entry.sha256 !== asset.sha256 ||
      entry.bytes !== Number(asset.bytes)
    )
      throw new Error("Restored database/file disagreement");
  }
  mkdirSync(config.assets, { mode: 0o700 });
  for (const asset of assets) {
    const entry = entries.get(`assets/${asset.path}`);
    const destination = join(resolve(config.assets), asset.path);
    mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
    writeFileSync(destination, verifiedFile(input, entry), {
      flag: "wx",
      mode: 0o600,
    });
  }
  console.log(
    "Standalone logical restore complete; managed Auth and application acceptance remain separate checks.",
  );
} catch {
  fail();
}
