import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { resolve, dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { options, command, sql, hash, safeFile, fail } from "./common.mjs";

try {
  process.umask(0o077);
  const config = options();
  if (
    config.quiesced !== "yes" ||
    !config.assets ||
    !config.output ||
    !/^[a-f0-9]{40}$/.test(config.commit ?? "")
  )
    throw new Error(
      "Require quiesced writers, assets, new output and release commit",
    );
  const output = resolve(config.output);
  const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
  if (output === repository || output.startsWith(repository + sep))
    throw new Error("Recovery points must be outside the repository");
  mkdirSync(output, { mode: 0o700 }); // Deliberately never reuse a recovery point.
  const files = [];
  function save(path, bytes) {
    const destination = join(output, path);
    mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
    writeFileSync(destination, bytes, { flag: "wx", mode: 0o600 });
    files.push({ path, bytes: bytes.length, sha256: hash(bytes) });
  }
  const startedAt = new Date().toISOString();
  // Writers/imports must remain stopped through this entire operation.
  save(
    "database.dump",
    command(config, "pg_dump", ["-Fc", "-d", config.database]),
  );
  save(
    "roles.sql",
    command(config, "pg_dumpall", [
      "--roles-only",
      "--no-role-passwords",
      "-l",
      config.database,
    ]),
  );
  const assets = JSON.parse(
    sql(
      config,
      "select coalesce(json_agg(row_to_json(a)), '[]'::json) from (select storage_path as path, bytes, sha256 from public.asset_versions order by storage_path) a;",
    ),
  );
  for (const asset of assets) {
    const bytes = readFileSync(safeFile(config.assets, asset.path));
    if (bytes.length !== Number(asset.bytes) || hash(bytes) !== asset.sha256)
      throw new Error("Published asset mismatch");
    save(`assets/${asset.path}`, bytes);
  }
  writeFileSync(
    join(output, "manifest.json"),
    JSON.stringify(
      {
        format: 1,
        startedAt,
        completedAt: new Date().toISOString(),
        commit: config.commit,
        database: config.database,
        scope: "logical-database-and-referenced-files",
        files,
      },
      null,
      2,
    ),
    { flag: "wx", mode: 0o600 },
  );
  console.log(
    "Recovery point created; encrypt and copy off-provider before treating it as retained.",
  );
} catch {
  fail();
}
