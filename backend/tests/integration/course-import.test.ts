import { afterAll, expect, it } from "vitest";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { importCourse } from "../../src/importing/import-course.js";
import { sql } from "../helpers/local-database.js";
const databaseUrl = process.env.TEST_DATABASE_URL!;
if (
  !databaseUrl ||
  !["localhost", "127.0.0.1", "[::1]"].includes(new URL(databaseUrl).hostname)
)
  throw new Error("Use local integration runner");
const roots: string[] = [];
const courses: string[] = [];
async function fixture(name = "two-lessons") {
  const root = await mkdtemp(join(tmpdir(), "buildtrail-import-db-"));
  roots.push(root);
  const directory = join(root, "source");
  await cp(`backend/tests/fixtures/content/${name}`, directory, {
    recursive: true,
  });
  const original = await readFile(join(directory, "manifest.json"), "utf8");
  const ids = new Map<string, string>();
  const manifest = JSON.parse(
    original.replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/g,
      (id) => {
        if (!ids.has(id)) ids.set(id, randomUUID());
        return ids.get(id)!;
      },
    ),
  );
  manifest.course.slug = `import-${manifest.course.id}`;
  courses.push(manifest.course.id);
  const save = () =>
    writeFile(join(directory, "manifest.json"), JSON.stringify(manifest));
  await save();
  const options = {
    databaseUrl,
    directory,
    assetsDirectory: join(root, "assets"),
    expectedActive: null as string | null,
  };
  return { manifest, save, options };
}
afterAll(async () => {
  if (courses.length) {
    const ids = courses.map((id) => `'${id}'`).join(",");
    await sql(`begin; set local session_replication_role = replica;
      delete from private.course_imports where version_id in (select id from public.course_versions where course_id in (${ids}));
      ${["search_documents", "asset_versions", "reference_versions", "item_versions", "lesson_versions", "milestone_versions", "lesson_routes", "item_identities", "lesson_identities", "course_versions", "course_routes"].map((table) => `delete from public.${table} where course_id in (${ids});`).join("\n")}
      delete from public.courses where id in (${ids}); commit;`);
  }
  for (const root of roots) await rm(root, { recursive: true, force: true });
});
it("imports either course size, persists teaching metadata and files, and safely repeats", async () => {
  for (const name of ["one-lesson", "two-lessons"]) {
    const { manifest, options } = await fixture(name);
    const first = await importCourse(options);
    expect(first.status).toBe("published");
    expect(await importCourse(options)).toEqual({
      ...first,
      status: "unchanged",
    });
    expect(
      await sql(
        `select count(*) from public.lesson_versions where version_id='${first.versionId}'`,
      ),
    ).toBe(String(manifest.lessons.length));
    expect(
      JSON.parse(
        await sql(
          `select manifest from private.course_imports where version_id='${first.versionId}'`,
        ),
      ),
    ).toEqual(manifest);
    const path = await sql(
      `select storage_path from public.asset_versions where version_id='${first.versionId}'`,
    );
    expect(
      await readFile(join(options.assetsDirectory, path), "utf8"),
    ).toContain("fixture");
    expect(
      await sql(
        `select active_version_id from public.courses where id='${manifest.course.id}'`,
      ),
    ).toBe(first.versionId);
  }
});
it("rejects changed content under the same version and stale publication; preserves prior editions and aliases", async () => {
  const { manifest, save, options } = await fixture();
  const first = await importCourse(options);
  manifest.course.title = "New edition";
  await save();
  await expect(importCourse(options)).rejects.toThrow(/version.*different/i);
  manifest.version = "1.0.1";
  manifest.course.slug += "-renamed";
  manifest.lessons[0].slug = "renamed";
  await save();
  await expect(importCourse(options)).rejects.toThrow(/active version/i);
  const second = await importCourse({
    ...options,
    expectedActive: first.versionId,
  });
  expect(second.versionId).not.toBe(first.versionId);
  expect(
    await sql(
      `select count(*) from public.course_routes where course_id='${manifest.course.id}'`,
    ),
  ).toBe("2");
  expect(
    await sql(
      `select count(*) from public.lesson_routes where course_id='${manifest.course.id}'`,
    ),
  ).toBe("3");
  expect(
    await sql(
      `select title from public.course_versions where id='${first.versionId}'`,
    ),
  ).not.toBe("New edition");
});
it("serializes simultaneous identical imports and rejects reassigned identities", async () => {
  const { manifest, save, options } = await fixture();
  const results = await Promise.all([
    importCourse(options),
    importCourse(options),
  ]);
  expect(results.map((result) => result.status).sort()).toEqual([
    "published",
    "unchanged",
  ]);
  expect(results[0]!.versionId).toBe(results[1]!.versionId);
  manifest.version = "1.0.1";
  manifest.lessons[0].checklist[0].id = manifest.lessons[1].checklist[0].id;
  manifest.lessons[1].checklist[0].id = randomUUID();
  await save();
  await expect(
    importCourse({ ...options, expectedActive: results[0]!.versionId }),
  ).rejects.toThrow(/identity/i);
});
it("rolls back all rows when durable file storage fails", async () => {
  const { manifest, options } = await fixture();
  await writeFile(options.assetsDirectory, "not a directory");
  await expect(importCourse(options)).rejects.toThrow();
  expect(
    await sql(
      `select count(*) from public.courses where id='${manifest.course.id}'`,
    ),
  ).toBe("0");
});
it("keeps import records private and frozen after publication", async () => {
  const { options } = await fixture();
  const result = await importCourse(options);
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await expect(
      client.query(
        "update private.course_imports set manifest='{}' where version_id=$1",
        [result.versionId],
      ),
    ).rejects.toThrow(/immutable/i);
    await client.query("set role authenticated");
    await expect(
      client.query("select * from private.course_imports"),
    ).rejects.toThrow(/permission/i);
  } finally {
    await client.end();
  }
});
it("preserves learner pins and never reactivates an older repeated import", async () => {
  const { manifest, save, options } = await fixture();
  const first = await importCourse(options);
  const oldManifest = JSON.stringify(manifest);
  const userId = randomUUID();
  await sql(
    `insert into private.app_users(id) values('${userId}'); insert into public.enrollments(user_id,course_id,pinned_version_id) values('${userId}','${manifest.course.id}','${first.versionId}');`,
  );
  try {
    manifest.version = "2.0.0";
    await save();
    const second = await importCourse({
      ...options,
      expectedActive: first.versionId,
    });
    expect(
      await sql(
        `select pinned_version_id from public.enrollments where user_id='${userId}'`,
      ),
    ).toBe(first.versionId);
    await writeFile(join(options.directory, "manifest.json"), oldManifest);
    expect((await importCourse(options)).versionId).toBe(first.versionId);
    expect(
      await sql(
        `select active_version_id from public.courses where id='${manifest.course.id}'`,
      ),
    ).toBe(second.versionId);
  } finally {
    await sql(`delete from private.app_users where id='${userId}'`);
  }
});
it("allows only one competing new edition to replace the expected active version", async () => {
  const { manifest, save, options } = await fixture();
  const first = await importCourse(options);
  manifest.version = "2.0.0";
  await save();
  const other = join(roots.at(-1)!, "other");
  await cp(options.directory, other, { recursive: true });
  await writeFile(
    join(other, "manifest.json"),
    JSON.stringify({ ...manifest, version: "3.0.0" }),
  );
  const results = await Promise.allSettled([
    importCourse({ ...options, expectedActive: first.versionId }),
    importCourse({
      ...options,
      directory: other,
      expectedActive: first.versionId,
    }),
  ]);
  expect(
    results.filter((result) => result.status === "fulfilled"),
  ).toHaveLength(1);
  expect(results.filter((result) => result.status === "rejected")).toHaveLength(
    1,
  );
  expect(
    await sql(
      `select count(*) from public.course_versions where course_id='${manifest.course.id}'`,
    ),
  ).toBe("2");
});
it("rejects withdrawn courses, reused lesson slugs and damaged saved files", async () => {
  const { manifest, save, options } = await fixture();
  const first = await importCourse(options);
  const path = await sql(
    `select storage_path from public.asset_versions where version_id='${first.versionId}'`,
  );
  const bytes = await readFile(join(options.assetsDirectory, path));
  await writeFile(join(options.assetsDirectory, path), "damaged");
  await expect(importCourse(options)).rejects.toThrow(/hash mismatch/);
  await writeFile(join(options.assetsDirectory, path), bytes);
  manifest.version = "2.0.0";
  const slug = manifest.lessons[0].slug;
  manifest.lessons[0].slug = manifest.lessons[1].slug;
  manifest.lessons[1].slug = slug;
  await save();
  await expect(
    importCourse({ ...options, expectedActive: first.versionId }),
  ).rejects.toThrow(/slug belongs/);
  await sql(
    `update public.courses set visibility='withdrawn' where id='${manifest.course.id}'`,
  );
  await expect(
    importCourse({ ...options, expectedActive: first.versionId }),
  ).rejects.toThrow(/Withdrawn/);
});

it("publishes and repeats through the actual local CLI", async () => {
  const { options } = await fixture("one-lesson");
  const args = [
    "--import",
    "tsx",
    "scripts/import-course.mjs",
    options.directory,
    "--publish",
    "--expected-active",
    "none",
    "--local",
    "--assets-dir",
    options.assetsDirectory,
  ];
  const first = JSON.parse(
    (await promisify(execFile)(process.execPath, args)).stdout,
  );
  const second = JSON.parse(
    (await promisify(execFile)(process.execPath, args)).stdout,
  );
  expect(first.status).toBe("published");
  expect(second).toEqual({ ...first, status: "unchanged" });
});

it("publishes only after remote storage verification and verifies remote objects on replay", async () => {
  const { manifest, options } = await fixture();
  const writes: string[] = [];
  const verified: string[] = [];
  const assetStore = {
    async write(path: string) {
      writes.push(path);
      // The new database snapshot is still uncommitted during the storage write.
      expect(
        await sql(
          `select count(*) from public.course_versions where course_id='${manifest.course.id}'`,
        ),
      ).toBe("0");
    },
    async verify(path: string) {
      verified.push(path);
    },
  };
  const first = await importCourse({ ...options, assetStore });
  expect(writes).toHaveLength(1);
  expect(await importCourse({ ...options, assetStore })).toEqual({
    ...first,
    status: "unchanged",
  });
  expect(verified).toEqual(writes);
  await expect(
    importCourse({
      ...options,
      assetStore: {
        ...assetStore,
        async verify() {
          throw Error("remote bytes missing");
        },
      },
    }),
  ).rejects.toThrow("remote bytes missing");
});
it("rolls back publication if remote verification fails and retains its local mirror", async () => {
  const { manifest, options } = await fixture();
  let storedPath = "";
  await expect(
    importCourse({
      ...options,
      assetStore: {
        async write(path) {
          storedPath = path;
          throw Error("remote verification failed");
        },
        async verify() {
          throw Error("unexpected replay");
        },
      },
    }),
  ).rejects.toThrow("remote verification failed");
  expect(
    await sql(
      `select count(*) from public.courses where id='${manifest.course.id}'`,
    ),
  ).toBe("0");
  expect(
    (await readFile(join(options.assetsDirectory, storedPath))).length,
  ).toBeGreaterThan(0);
});
