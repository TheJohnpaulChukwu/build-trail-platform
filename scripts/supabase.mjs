import { existsSync, realpathSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
export function localWorkdir() {
  return process.env.BUILDTRAIL_SUPABASE_WORKDIR
    ? resolve(process.env.BUILDTRAIL_SUPABASE_WORKDIR)
    : fileURLToPath(new URL("../database", import.meta.url));
}
/** Derive SQL container identity from the same trusted configuration as the CLI. */
export function localDatabaseContainer(workdir = localWorkdir()) {
  const config = readFileSync(
    resolve(workdir, "supabase/config.jsonc"),
    "utf8",
  );
  const matches = [...config.matchAll(/"project_id"\s*:\s*"([^"]+)"/g)];
  const id = matches[0]?.[1];
  if (matches.length !== 1 || !id || !/^[a-zA-Z0-9_-]{1,64}$/.test(id))
    throw new Error("Invalid local Supabase project identity");
  return `supabase_db_${id}`;
}
export function localEnvironment() {
  const env = { ...process.env };
  const socket = `/run/user/${process.getuid?.()}/podman/podman.sock`;
  if (
    !env.DOCKER_HOST &&
    !existsSync("/var/run/docker.sock") &&
    existsSync(socket)
  ) {
    env.DOCKER_HOST = `unix://${socket}`;
  }
  // This PATH is passed only to the Supabase child, never to the user's shell.
  if (env.DOCKER_HOST?.includes("/podman/")) {
    const lookup = spawnSync("which", ["podman"], { encoding: "utf8", env });
    // Nested trusted commands inherit the shim PATH; retain the real binary.
    const executable = env.BUILDTRAIL_REAL_PODMAN ?? lookup.stdout?.trim();
    if (lookup.status === 0 && executable && existsSync(executable)) {
      env.BUILDTRAIL_REAL_PODMAN = realpathSync(executable);
      const localBin = fileURLToPath(new URL("./local-bin/", import.meta.url));
      env.PATH = [
        localBin,
        ...(env.PATH ?? "").split(":").filter((entry) => entry !== localBin),
      ].join(":");
    }
  }
  return env;
}
export function cli(args, options = {}) {
  return spawnSync(
    fileURLToPath(new URL("../node_modules/.bin/supabase", import.meta.url)),
    ["--workdir", localWorkdir(), ...args],
    { env: localEnvironment(), encoding: "utf8", ...options },
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = cli(process.argv.slice(2), { stdio: "inherit" });
  if (result.error)
    console.error("Could not start Supabase CLI:", result.error.message);
  process.exit(result.status ?? 1);
}
