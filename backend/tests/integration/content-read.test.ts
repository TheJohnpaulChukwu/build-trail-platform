import { afterAll, beforeAll, expect, it } from "vitest";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { importCourse } from "../../src/importing/import-course.js";
import { createApplicationHandler } from "../../src/composition.js";
import { loadServerConfig } from "../../src/config.js";
import {
  manifestSchema,
  type CourseManifest,
} from "../../../shared/contracts/content/manifest.js";
import { sql } from "../helpers/local-database.js";
const databaseUrl = process.env.TEST_DATABASE_URL!;
if (
  !databaseUrl ||
  !["localhost", "127.0.0.1", "[::1]"].includes(new URL(databaseUrl).hostname)
)
  throw new Error("Use local integration runner");
let root: string,
  manifest: CourseManifest,
  first: string,
  second: string,
  server: Server,
  base: string,
  oldSlug: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "buildtrail-reads-"));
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
  manifest.lessons[0]!.demos = [
    {
      id: "token-bucket",
      sectionId: manifest.lessons[0]!.sections[0]!.id,
      preset: "unit",
    },
  ];
  manifest.course.slug = `read-${manifest.course.id}`;
  oldSlug = manifest.course.slug;
  const save = () =>
    writeFile(join(directory, "manifest.json"), JSON.stringify(manifest));
  await save();
  const options = {
    databaseUrl,
    directory,
    assetsDirectory: join(root, "assets"),
    expectedActive: null as string | null,
  };
  first = (await importCourse(options)).versionId;
  manifest.version = "2.0.0";
  manifest.course.title = "Updated edition";
  manifest.course.slug += "-new";
  manifest.lessons[0]!.slug = "renamed-lesson";
  await save();
  second = (await importCourse({ ...options, expectedActive: first }))
    .versionId;
  server = createServer(
    createApplicationHandler(
      loadServerConfig({
        APP_ENV: "test",
        SUPABASE_URL: process.env.TEST_SUPABASE_URL,
        SUPABASE_PUBLISHABLE_KEY: process.env.TEST_SUPABASE_ANON_KEY,
        APP_ORIGIN: "http://127.0.0.1:5173",
        RELEASE: "test",
        REQUEST_TIMEOUT_MS: "5000",
      }),
      fetch,
      () => {},
    ),
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No server");
  base = `http://127.0.0.1:${address.port}/api/v1/content`;
});
afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((e) => (e ? reject(e) : resolve())),
    );
  }
  if (manifest)
    await sql(`begin; set local session_replication_role=replica;
  delete from private.course_imports where version_id in(select id from public.course_versions where course_id='${manifest.course.id}');
  ${["search_documents", "asset_versions", "reference_versions", "item_versions", "lesson_versions", "milestone_versions", "lesson_routes", "item_identities", "lesson_identities", "course_versions", "course_routes"].map((t) => `delete from public.${t} where course_id='${manifest.course.id}';`).join("\n")}
  delete from public.courses where id='${manifest.course.id}';commit;`);
  if (root) await rm(root, { recursive: true, force: true });
});
async function get(kind: string, params: Record<string, string> = {}) {
  return fetch(`${base}/${kind}?${new URLSearchParams(params)}`);
}
function pin(versionId = first) {
  return { courseId: manifest.course.id, versionId };
}
it("lists public courses with bounded deterministic pagination and active metadata", async () => {
  let after: string | undefined;
  const ids: string[] = [];
  for (let page = 0; page < 50; page++) {
    const response = await get("courses", {
      limit: "1",
      ...(after ? { after } : {}),
    });
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.courses.length).toBeLessThanOrEqual(1);
    for (const c of data.courses) {
      ids.push(c.courseId);
      if (c.courseId === manifest.course.id) {
        expect(c.edition.versionId).toBe(second);
        expect(c.edition.title).toBe("Updated edition");
      }
    }
    if (!data.nextCursor) break;
    after = data.nextCursor;
  }
  expect(ids).toContain(manifest.course.id);
  expect(ids).toEqual([...new Set(ids)].sort());
  expect(
    (await get("courses", { after: "ffffffff-ffff-4fff-bfff-ffffffffffff" }))
      .status,
  ).toBe(200);
});
it("resolves a historical course slug to canonical route and active edition", async () => {
  const response = await get("course", { slug: oldSlug });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toMatchObject({
    courseId: manifest.course.id,
    slug: manifest.course.slug,
    edition: { versionId: second },
  });
});
it("keeps outline and aliased lesson reads on the requested retained edition", async () => {
  for (const versionId of [first, second]) {
    const outline = await get("outline", pin(versionId));
    expect(outline.status).toBe(200);
    const body = await outline.json();
    expect(body.versionId).toBe(versionId);
    expect(body.lessons).toHaveLength(2);
    expect(body.references).toHaveLength(1);
    expect(body.lessons.map((l: { position: number }) => l.position)).toEqual([
      0, 1,
    ]);
    const lesson = await get("lesson", { ...pin(versionId), slug: "lesson-1" });
    expect(lesson.status).toBe(200);
    const data = await lesson.json();
    expect(data.versionId).toBe(versionId);
    expect(data.slug).toBe(versionId === first ? "lesson-1" : "renamed-lesson");
    expect(data.ast.schemaVersion).toBe(1);
    expect(data.sections.length).toBeGreaterThan(0);
    expect(data.teaching).toEqual(
      manifest.lessons[0]!.sections.map(({ id, stage, role }) => ({
        sectionId: id,
        stage,
        role,
        visuals: manifest.lessons[0]!.visuals.filter((v) => v.sectionId === id),
        demos: manifest.lessons[0]!.demos.filter((v) => v.sectionId === id),
      })),
    );
    expect(
      data.items.some((i: { kind: string }) => i.kind === "checklist"),
    ).toBe(true);
    expect(JSON.stringify(data)).not.toMatch(
      /userId|notes|workspaceEpoch|storage_path/,
    );
  }
});
it("reads a reference from the explicit version without private fields", async () => {
  const response = await get("reference", {
    ...pin(),
    slug: manifest.references[0]!.slug,
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.versionId).toBe(first);
  expect(body.anchors.length).toBeGreaterThan(0);
  expect(body.ast.blocks.length).toBeGreaterThan(0);
});
it("returns generic absence for missing routes, mismatched pins and withdrawn content", async () => {
  for (const [kind, params] of [
    ["course", { slug: "missing" }],
    ["outline", { ...pin(), courseId: randomUUID() }],
    ["lesson", { ...pin(), slug: "missing" }],
    ["lesson", { ...pin(randomUUID()), slug: "lesson-1" }],
    ["reference", { ...pin(), slug: "missing" }],
  ] as const)
    expect((await get(kind, params)).status).toBe(404);
  await sql(
    `update public.courses set visibility='withdrawn' where id='${manifest.course.id}';`,
  );
  try {
    for (const [kind, params] of [
      ["course", { slug: oldSlug }],
      ["outline", pin()],
      ["lesson", { ...pin(), slug: "lesson-1" }],
      ["reference", { ...pin(), slug: manifest.references[0]!.slug }],
    ] as const)
      expect((await get(kind, params)).status).toBe(404);
    // Public content endpoints deliberately ignore session privileges.
    expect(
      (
        await fetch(`${base}/outline?${new URLSearchParams(pin())}`, {
          headers: { authorization: "Bearer owner-or-malformed-session" },
        })
      ).status,
    ).toBe(404);
  } finally {
    await sql(
      `update public.courses set visibility='listed' where id='${manifest.course.id}';`,
    );
  }
});
it("rejects malformed/duplicate input and wrong HTTP methods", async () => {
  expect((await get("outline", { courseId: manifest.course.id })).status).toBe(
    400,
  );
  expect((await get("courses", { limit: "51" })).status).toBe(400);
  expect((await fetch(`${base}/courses?limit=1&limit=2`)).status).toBe(400);
  expect((await fetch(`${base}/courses`, { method: "POST" })).status).toBe(405);
});

it("denies draft editions and normalizes UUID query casing", async () => {
  const draft = randomUUID();
  await sql(`insert into public.course_versions(id,course_id,version_label,source_hash,manifest_hash,title,summary,language,prerequisites,metadata)
    select '${draft}',course_id,'3.0.0',source_hash,manifest_hash,title,summary,language,prerequisites,metadata from public.course_versions where id='${second}';`);
  expect((await get("outline", pin(draft))).status).toBe(404);
  await sql(`insert into public.milestone_versions select (jsonb_populate_record(null::public.milestone_versions, to_jsonb(m) || jsonb_build_object('version_id','${draft}'))).* from public.milestone_versions m where version_id='${first}';
    insert into public.lesson_versions select (jsonb_populate_record(null::public.lesson_versions, to_jsonb(l) || jsonb_build_object('version_id','${draft}'))).* from public.lesson_versions l where version_id='${first}';
    insert into private.course_imports select '${draft}',manifest from private.course_imports where version_id='${first}';`);
  expect(
    await sql(
      `select public.read_lesson_teaching('${manifest.course.id}','${draft}','${manifest.lessons[0]!.id}') is null;`,
    ),
  ).toBe("t");
  expect(
    (
      await get("outline", {
        courseId: manifest.course.id.toUpperCase(),
        versionId: first.toUpperCase(),
      })
    ).status,
  ).toBe(200);
});

it("exposes only authored teaching labels through the public RPC and denies hidden/mismatched content", async () => {
  const lessonId = manifest.lessons[0]!.id;
  const call = `public.read_lesson_teaching('${manifest.course.id}','${first}','${lessonId}')`;
  const labels = JSON.parse(await sql(`set role anon; select ${call};`));
  expect(labels).toEqual(
    manifest.lessons[0]!.sections.map(({ id, stage, role }) => ({
      sectionId: id,
      stage,
      role,
      visuals: manifest.lessons[0]!.visuals.filter((v) => v.sectionId === id),
      demos: manifest.lessons[0]!.demos.filter((v) => v.sectionId === id),
    })),
  );
  expect(
    await sql(
      `select public.read_lesson_teaching('${randomUUID()}','${first}','${lessonId}') is null;`,
    ),
  ).toBe("t");
  expect(
    await sql(
      `select public.read_lesson_teaching('${manifest.course.id}','${randomUUID()}','${lessonId}') is null;`,
    ),
  ).toBe("t");
  // Even the function owner cannot use this public-only projection to reveal withdrawn material.
  expect(
    await sql(
      `begin; update public.courses set visibility='withdrawn' where id='${manifest.course.id}'; select ${call} is null; rollback;`,
    ),
  ).toBe("t");
  expect(
    await sql(
      `begin; update public.courses set active_version_id=null where id='${manifest.course.id}'; select ${call} is null; rollback;`,
    ),
  ).toBe("t");
  await expect(
    sql(
      `set role anon; select private.read_lesson_teaching('${manifest.course.id}','${first}','${lessonId}');`,
    ),
  ).rejects.toThrow();
  await expect(
    sql("set role anon; select manifest from private.course_imports limit 1;"),
  ).rejects.toThrow();
});
