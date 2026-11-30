import { spawnSync } from "node:child_process";
import { cli, localEnvironment, localDatabaseContainer } from "./supabase.mjs";
const result = cli(["status", "-o", "json"]);
if (result.status !== 0) {
  console.error("Local Supabase is required. Run npm run db:start first.");
  process.exit(1);
}
const status = JSON.parse(result.stdout);
const address = new URL(status.API_URL);
if (!["127.0.0.1", "localhost"].includes(address.hostname)) {
  console.error("Integration tests refuse non-loopback Supabase targets.");
  process.exit(1);
}
const database = new URL(status.DB_URL);
if (!["127.0.0.1", "localhost", "[::1]"].includes(database.hostname)) {
  throw new Error("Integration fixtures refuse non-loopback database targets");
}
const localEnv = localEnvironment();
for (const key of ["DOCKER_HOST", "CONTAINER_HOST"])
  if (localEnv[key] && !localEnv[key].startsWith("unix://"))
    throw new Error("Integration fixtures require a local container socket");
if (localEnv.DOCKER_CONTEXT && localEnv.DOCKER_CONTEXT !== "default")
  throw new Error(
    "Integration fixtures require the default local container context",
  );
const env = {
  ...localEnv,
  TEST_DATABASE_ENGINE: localEnv.DOCKER_HOST?.includes("/podman/")
    ? "podman"
    : "docker",
  TEST_SUPABASE_URL: status.API_URL,
  TEST_DATABASE_URL: status.DB_URL,
  TEST_DATABASE_CONTAINER: localDatabaseContainer(),
  TEST_SUPABASE_ANON_KEY: status.ANON_KEY,
  TEST_SUPABASE_SERVICE_KEY: status.SERVICE_ROLE_KEY,
};
const requested = process.argv.slice(2);
const coverage = requested.includes("--coverage");
const filters = requested.filter((arg) => arg !== "--coverage");
if (filters.some((arg) => arg.startsWith("-")))
  throw new Error("Use test file filters and optional --coverage");
const args = [
  "node_modules/vitest/vitest.mjs",
  "run",
  "--config",
  "backend/vitest.config.ts",
  ...filters,
];
if (coverage) args.push("--coverage");
else if (filters.length === 0) args.push("backend/tests/integration");
const run = spawnSync(process.execPath, args, { env, stdio: "inherit" });
process.exit(run.status ?? 1);
