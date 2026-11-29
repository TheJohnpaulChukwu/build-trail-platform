import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { cli } from "./supabase.mjs";

export function importArguments(args) {
  const [directory, ...flags] = args;
  if (!directory || directory.startsWith("-"))
    throw new Error(
      "Usage: npm run course:import -- <directory> [--publish --expected-active none|UUID --local --assets-dir <directory>]",
    );
  const result = {
    directory,
    publish: false,
    local: false,
    assetsDirectory: ".local/course-assets",
  };
  const seen = new Set();
  for (let index = 0; index < flags.length; index++) {
    const flag = flags[index];
    if (seen.has(flag)) throw new Error(`Duplicate option: ${flag}`);
    seen.add(flag);
    if (flag === "--publish") result.publish = true;
    else if (flag === "--local") result.local = true;
    else if (flag === "--expected-active" || flag === "--assets-dir") {
      const value = flags[++index];
      if (!value || value.startsWith("--"))
        throw new Error(`Missing value for ${flag}`);
      if (flag === "--assets-dir") result.assetsDirectory = value;
      else {
        if (
          value !== "none" &&
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
            value,
          )
        )
          throw new Error("Expected active version must be none or a UUID");
        result.expectedActive = value === "none" ? null : value;
      }
    } else throw new Error(`Unknown option: ${flag}`);
  }
  if (result.publish && !("expectedActive" in result))
    throw new Error("Publication requires --expected-active none|UUID");
  if (
    !result.publish &&
    (result.local || "expectedActive" in result || seen.has("--assets-dir"))
  )
    throw new Error("Database and asset options require --publish");
  return result;
}
async function main() {
  const options = importArguments(process.argv.slice(2));
  if (!options.publish) {
    const { validateCourseDirectory } =
      await import("../backend/src/importing/bundle.ts");
    const bundle = await validateCourseDirectory(options.directory);
    console.log(
      JSON.stringify(
        {
          status: "validated",
          courseId: bundle.manifest.course.id,
          version: bundle.manifest.version,
          lessons: bundle.lessons.length,
          sourceHash: bundle.sourceHash,
        },
        null,
        2,
      ),
    );
    return;
  }
  let databaseUrl = process.env.BUILDTRAIL_IMPORT_DATABASE_URL;
  if (options.local) {
    const status = cli(["status", "-o", "json"]);
    if (status.status !== 0)
      throw new Error("Local Supabase is required; run npm run db:start");
    databaseUrl = JSON.parse(status.stdout).DB_URL;
    if (
      !databaseUrl ||
      !["localhost", "127.0.0.1", "[::1]"].includes(
        new URL(databaseUrl).hostname,
      )
    )
      throw new Error("--local requires a loopback database");
  }
  if (!databaseUrl)
    throw new Error(
      "Use --local or set BUILDTRAIL_IMPORT_DATABASE_URL in the operator environment",
    );
  const { importCourse } =
    await import("../backend/src/importing/import-course.ts");
  const result = await importCourse({
    ...options,
    databaseUrl,
    assetsDirectory: resolve(options.assetsDirectory),
  });
  console.log(JSON.stringify(result, null, 2));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`Import failed: ${error.message}`);
    process.exitCode = 1;
  });
}
