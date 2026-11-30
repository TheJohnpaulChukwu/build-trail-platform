import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";

export function options() {
  const args = process.argv.slice(2);
  const result = {};
  for (let i = 0; i < args.length; i += 2) {
    if (
      !/^--[a-z-]+$/.test(args[i]) ||
      !args[i + 1] ||
      args[i + 1].startsWith("--")
    )
      throw new Error("Use explicit --option value pairs");
    result[args[i].slice(2)] = args[i + 1];
  }
  if (!/^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(result.database ?? ""))
    throw new Error("An explicit simple database name is required");
  if (
    result.container &&
    !/^buildtrail-recovery-[a-z0-9-]+$/.test(result.container)
  )
    throw new Error(
      "Container mode is restricted to disposable recovery containers",
    );
  if (
    !result.container &&
    (!process.env.PGHOST ||
      !process.env.PGUSER ||
      !process.env.PGPORT ||
      process.env.PGSSLMODE !== "verify-full")
  )
    throw new Error(
      "Set explicit PGHOST, PGPORT, PGUSER and PGSSLMODE=verify-full for remote backup",
    );
  return result;
}

/** PostgreSQL credentials use libpq environment or a protected password file, never CLI URLs. */
export function command(config, executable, args, input) {
  const engine = process.env.CONTAINER_ENGINE ?? "podman";
  if (!["podman", "docker"].includes(engine))
    throw new Error("Unsupported engine");
  const command = config.container ? engine : executable;
  const parameters = config.container
    ? ["exec", "-i", config.container, executable, "-U", "postgres", ...args]
    : args;
  const result = spawnSync(command, parameters, {
    input,
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0)
    throw new Error(
      `${executable} failed; inspect access/configuration privately`,
    );
  return result.stdout;
}

export function sql(config, query) {
  return command(
    config,
    "psql",
    ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-d", config.database],
    query,
  )
    .toString()
    .trim();
}

export function hash(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Refuse traversal and symlinks at every path component, including the root. */
export function safeFile(root, relative) {
  if (
    typeof relative !== "string" ||
    relative.includes("\\") ||
    relative.split("/").some((p) => !p || p === "." || p === "..") ||
    [...relative].some((character) => character.charCodeAt(0) < 32)
  )
    throw new Error("Unsafe asset path");
  const absoluteRoot = resolve(root);
  let current = sep;
  for (const part of absoluteRoot.split(sep).filter(Boolean)) {
    current = resolve(current, part);
    if (lstatSync(current).isSymbolicLink()) throw new Error("Symlink refused");
  }
  for (const part of relative.split("/")) {
    current = resolve(current, part);
    if (lstatSync(current).isSymbolicLink()) throw new Error("Symlink refused");
  }
  if (!lstatSync(current).isFile()) throw new Error("Regular file required");
  return current;
}

export function verifiedFile(root, entry) {
  const bytes = readFileSync(safeFile(root, entry.path));
  if (bytes.length !== entry.bytes || hash(bytes) !== entry.sha256)
    throw new Error("Backup integrity mismatch");
  return bytes;
}

export function fail() {
  // Never print raw driver/filesystem errors: they can contain private paths, SQL or URLs.
  console.error(
    "Recovery operation refused or failed. Check explicit inputs, integrity and private connection configuration.",
  );
  process.exitCode = 1;
}
