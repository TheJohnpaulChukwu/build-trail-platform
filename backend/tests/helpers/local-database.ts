import { execFile } from "node:child_process";
import { promisify } from "node:util";

const exec = promisify(execFile);

/**
 * Run trusted fixture SQL against the local test container. The runner discovers
 * configuration once; each call retains a fresh psql session so roles, temporary
 * objects and unfinished transactions cannot leak into the next fixture call.
 */
export async function sql(input: string): Promise<string> {
  const url = process.env.TEST_SUPABASE_URL;
  if (
    !url ||
    !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname)
  )
    throw new Error("Fixture SQL requires a local test target");
  const engine = process.env.TEST_DATABASE_ENGINE;
  if (engine !== "docker" && engine !== "podman")
    throw new Error(
      "Use the integration runner to configure the database engine",
    );
  for (const key of ["DOCKER_HOST", "CONTAINER_HOST"])
    if (process.env[key] && !process.env[key]?.startsWith("unix://"))
      throw new Error("Fixture SQL requires a local container socket");
  if (process.env.DOCKER_CONTEXT && process.env.DOCKER_CONTEXT !== "default")
    throw new Error("Fixture SQL requires the default local container context");
  const container = process.env.TEST_DATABASE_CONTAINER;
  if (!container || !/^supabase_db_[A-Za-z0-9_-]{1,64}$/.test(container))
    throw new Error("Use the integration runner to select the local database");
  const command = exec(
    engine,
    [
      "exec",
      "-i",
      container,
      "psql",
      "-X",
      "-q",
      "-A",
      "-t",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      "postgres",
    ],
    { encoding: "utf8", timeout: 30_000 },
  );
  command.child.stdin?.end(input);
  return (await command).stdout.trim();
}
