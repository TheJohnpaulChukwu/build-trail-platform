import { beforeAll, afterAll, it, expect } from "vitest";
import {
  mkdtemp,
  cp,
  readFile,
  writeFile,
  rm,
  rename,
  symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { execFileSync } from "node:child_process";
import { importCourse } from "../../src/importing/import-course.js";
import { createApplicationHandler } from "../../src/composition.js";
import { loadServerConfig } from "../../src/config.js";
import {
  manifestSchema,
  type CourseManifest,
} from "../../../shared/contracts/content/manifest.js";
import { sql } from "../helpers/local-database.js";
let root: string,
  manifest: CourseManifest,
  first: string,
  second: string,
  base: string,
  server: Server;
let original: Buffer;
const databaseUrl = process.env.TEST_DATABASE_URL!;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "buildtrail-downloads-"));
  const directory = join(root, "source");
  await cp("backend/tests/fixtures/content/two-lessons", directory, {
    recursive: true,
  });
  const ids = new Map<string, string>();
  const source = (
    await readFile(join(directory, "manifest.json"), "utf8")
  ).replace(
    /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/g,
    (id) => {
      if (!ids.has(id)) ids.set(id, randomUUID());
      return ids.get(id)!;
    },
  );
  manifest = manifestSchema.parse(JSON.parse(source));
  manifest.course.slug = `downloads-${manifest.course.id}`;
  await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest));
  original = await readFile(join(directory, manifest.starter.files[0]!.path));
  const options = {
    databaseUrl,
    directory,
    assetsDirectory: join(root, "assets"),
    expectedActive: null as string | null,
  };
  first = (await importCourse(options)).versionId;
  manifest.version = "2.0.0";
  const changed = Buffer.from("A changed starter in the next edition.\n");
  await writeFile(join(directory, manifest.starter.files[0]!.path), changed);
  manifest.starter.files[0]!.sha256 = createHash("sha256")
    .update(changed)
    .digest("hex");
  await writeFile(join(directory, "manifest.json"), JSON.stringify(manifest));
  second = (await importCourse({ ...options, expectedActive: first }))
    .versionId;
  server = createServer(
    createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        APP_ORIGIN: "http://127.0.0.1:5173",
        SUPABASE_URL: process.env.TEST_SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY: process.env.TEST_SUPABASE_ANON_KEY,
        RELEASE: "test",
        REQUEST_TIMEOUT_MS: "5000",
        BUILDTRAIL_ASSETS_DIRECTORY: join(root, "assets"),
      }),
      fetch,
      () => {},
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error("No server");
  base = `http://127.0.0.1:${address.port}/api/v1/content`;
});
afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (manifest)
    await sql(`begin;set local session_replication_role=replica;
 delete from private.course_imports where version_id in(select id from public.course_versions where course_id='${manifest.course.id}');
 ${["search_documents", "asset_versions", "reference_versions", "item_versions", "lesson_versions", "milestone_versions", "lesson_routes", "item_identities", "lesson_identities", "course_versions", "course_routes"].map((t) => `delete from public.${t} where course_id='${manifest.course.id}';`).join("\n")}
 delete from public.courses where id='${manifest.course.id}';commit;`);
  if (root) await rm(root, { recursive: true, force: true });
});
function get(
  kind: string,
  versionId = first,
  extra: Record<string, string> = {},
) {
  return fetch(
    `${base}/${kind}?${new URLSearchParams({ courseId: manifest.course.id, versionId, ...extra })}`,
  );
}
it("lists public starter metadata without storage paths and serves retained exact bytes", async () => {
  const response = await get("starter");
  expect(response.status).toBe(200);
  const inventory = await response.json();
  expect(inventory.versionId).toBe(first);
  expect(inventory.files).toHaveLength(manifest.starter.files.length);
  expect(JSON.stringify(inventory)).not.toContain("storagePath");
  expect(inventory.files[0].path).not.toContain("starter/");
  const file = await get("file", first, {
    assetId: manifest.starter.files[0]!.id,
  });
  expect(file.status).toBe(200);
  expect(file.headers.get("content-disposition")).toContain("attachment;");
  expect(file.headers.get("cache-control")).toBe("no-store");
  expect(file.headers.get("x-content-type-options")).toBe("nosniff");
  expect(Buffer.from(await file.arrayBuffer())).toEqual(original);
  const current = await get("file", second, {
    assetId: manifest.starter.files[0]!.id,
  });
  expect(await current.text()).toBe("A changed starter in the next edition.\n");
});
it("downloads an extractable ZIP rooted at the starter directory with a matching checksum", async () => {
  const response = await get("archive");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/zip");
  const bytes = Buffer.from(await response.arrayBuffer());
  expect(response.headers.get("x-content-sha256")).toBe(
    createHash("sha256").update(bytes).digest("hex"),
  );
  const names = JSON.parse(
    execFileSync(
      "python3",
      [
        "-c",
        "import sys,io,zipfile,json; z=zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); assert z.testzip() is None; print(json.dumps(z.namelist()))",
      ],
      { input: bytes, encoding: "utf8" },
    ),
  );
  expect(names.sort()).toEqual(
    manifest.starter.files.map((f) => f.path.slice("starter/".length)).sort(),
  );
});
it("denies unknown and withdrawn files and rejects path-based, duplicate and wrong-method requests", async () => {
  expect((await get("file", first, { assetId: randomUUID() })).status).toBe(
    404,
  );
  expect((await get("archive", randomUUID())).status).toBe(404);
  expect(
    (
      await get("file", first, {
        assetId: manifest.starter.files[0]!.id,
        path: "../../secret",
      })
    ).status,
  ).toBe(400);
  expect(
    (
      await fetch(
        `${base}/archive?courseId=${manifest.course.id}&versionId=${first}&versionId=${second}`,
      )
    ).status,
  ).toBe(400);
  expect((await fetch(`${base}/archive`, { method: "POST" })).status).toBe(405);
  await sql(
    `update public.courses set visibility='withdrawn' where id='${manifest.course.id}';`,
  );
  try {
    for (const kind of ["starter", "file", "archive"])
      expect(
        (
          await get(
            kind,
            first,
            kind === "file" ? { assetId: manifest.starter.files[0]!.id } : {},
          )
        ).status,
      ).toBe(404);
  } finally {
    await sql(
      `update public.courses set visibility='listed' where id='${manifest.course.id}';`,
    );
  }
});
it("fails closed for missing, corrupted and escaping filesystem bytes", async () => {
  const path = join(
    root,
    "assets",
    manifest.course.id,
    first,
    manifest.starter.files[0]!.path,
  );
  const assetId = manifest.starter.files[0]!.id;
  await writeFile(path, Buffer.alloc(original.length, 120));
  try {
    expect((await get("file", first, { assetId })).status).toBe(503);
    expect((await get("archive")).status).toBe(503);
  } finally {
    await writeFile(path, original);
  }
  await rename(path, path + ".saved");
  try {
    expect((await get("file", first, { assetId })).status).toBe(503);
    const outside = join(root, "outside");
    await writeFile(outside, original);
    await symlink(outside, path);
    expect((await get("file", first, { assetId })).status).toBe(503);
    await rm(path);
  } finally {
    await rename(path + ".saved", path);
  }
});
