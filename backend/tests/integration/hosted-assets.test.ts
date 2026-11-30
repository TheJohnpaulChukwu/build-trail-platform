import { it, expect } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { cp, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { sql } from "../helpers/local-database.js";
import { importCourse } from "../../src/importing/import-course.js";
import { createImportAssetStore } from "../../src/adapters/supabase/import-assets.js";
import { createApplicationHandler } from "../../src/composition.js";
import { loadServerConfig } from "../../src/config.js";
import { manifestSchema } from "../../../shared/contracts/content/manifest.js";

// Storage is intentionally disabled in the normal development baseline. Run this
// explicitly on a disposable Storage-enabled stack; skipped is not pass evidence.
it.skipIf(process.env.TEST_STORAGE_ENABLED !== "1")(
  "imports and serves private Storage assets with real publication, integrity and RLS denials",
  async () => {
    const url = process.env.TEST_SUPABASE_URL!;
    const databaseUrl = process.env.TEST_DATABASE_URL!;
    for (const value of [url, databaseUrl]) {
      if (
        !value ||
        !["127.0.0.1", "localhost", "[::1]"].includes(new URL(value).hostname)
      )
        throw Error("Storage fixtures require a disposable loopback stack");
    }
    await sql(await readFile("scripts/hosting/course-assets.sql", "utf8"));
    const admin = createClient(url, process.env.TEST_SUPABASE_SERVICE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    }).storage.from("course-assets");
    const publicStore = createClient(url, process.env.TEST_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    }).storage.from("course-assets");
    const root = await mkdtemp(join(tmpdir(), "buildtrail-storage-"));
    const directory = join(root, "source");
    await cp("backend/tests/fixtures/content/two-lessons", directory, {
      recursive: true,
    });
    const ids = new Map<string, string>();
    const manifest = manifestSchema.parse(
      JSON.parse(
        (await readFile(join(directory, "manifest.json"), "utf8")).replace(
          /[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/g,
          (id) => {
            if (!ids.has(id)) ids.set(id, randomUUID());
            return ids.get(id)!;
          },
        ),
      ),
    );
    manifest.course.slug = `storage-${manifest.course.id}`;
    const save = () =>
      writeFile(join(directory, "manifest.json"), JSON.stringify(manifest));
    await save();
    const asset = manifest.starter.files[0]!;
    const bytes = await readFile(join(directory, asset.path));
    const paths: string[] = [];
    const assetStore = createImportAssetStore({
      url,
      secret: process.env.TEST_SUPABASE_SERVICE_KEY!,
      bucket: "course-assets",
    });
    const options = {
      directory,
      databaseUrl,
      assetsDirectory: join(root, "mirror"),
      expectedActive: null as string | null,
      assetStore,
    };
    const server = createServer(
      createApplicationHandler(
        loadServerConfig({
          APP_ENV: "test",
          APP_ORIGIN: "http://127.0.0.1:5173",
          SUPABASE_URL: url,
          SUPABASE_PUBLISHABLE_KEY: process.env.TEST_SUPABASE_ANON_KEY,
          BUILDTRAIL_ASSETS_BUCKET: "course-assets",
          RELEASE: "storage-test",
          REQUEST_TIMEOUT_MS: "5000",
        }),
        fetch,
        () => {},
      ),
    );
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const address = server.address();
      if (!address || typeof address === "string")
        throw Error("No server address");
      const first = await importCourse(options);
      const firstPath = `${manifest.course.id}/${first.versionId}/${asset.path}`;
      paths.push(firstPath);
      expect(await importCourse(options)).toEqual({
        ...first,
        status: "unchanged",
      });
      expect(await readFile(join(options.assetsDirectory, firstPath))).toEqual(
        bytes,
      );
      const get = (versionId: string, kind = "file") =>
        fetch(
          `http://127.0.0.1:${address.port}/api/v1/content/${kind}?courseId=${manifest.course.id}&versionId=${versionId}${kind === "file" ? `&assetId=${asset.id}` : ""}`,
        );
      expect(
        Buffer.from(await (await get(first.versionId)).arrayBuffer()),
      ).toEqual(bytes);
      expect((await get(first.versionId, "archive")).status).toBe(200);
      expect((await publicStore.download(firstPath)).error).toBeNull();
      // Uploads never overwrite a previous object, even with operator credentials.
      await expect(
        assetStore.write(firstPath, bytes, "text/plain"),
      ).rejects.toThrow("Course asset storage failed");
      expect(
        (await publicStore.upload(`${manifest.course.id}/unauthorized`, bytes))
          .error,
      ).not.toBeNull();
      expect((await publicStore.update(firstPath, bytes)).error).not.toBeNull();
      // Published metadata is required; a correctly addressed orphan is still private.
      const orphan = `${manifest.course.id}/${randomUUID()}/starter/orphan.txt`;
      paths.push(orphan);
      expect(
        (await admin.upload(orphan, bytes, { contentType: "text/plain" }))
          .error,
      ).toBeNull();
      expect((await publicStore.download(orphan)).error).not.toBeNull();
      manifest.version = "2.0.0";
      await save();
      const second = await importCourse({
        ...options,
        expectedActive: first.versionId,
      });
      paths.push(`${manifest.course.id}/${second.versionId}/${asset.path}`);
      expect((await get(first.versionId)).status).toBe(200);
      expect((await get(second.versionId)).status).toBe(200);
      // A real Storage write denial must leave no third published snapshot.
      manifest.version = "3.0.0";
      await save();
      const deniedStore = createImportAssetStore({
        url,
        secret: process.env.TEST_SUPABASE_ANON_KEY!,
        bucket: "course-assets",
      });
      await expect(
        importCourse({
          ...options,
          expectedActive: second.versionId,
          assetStore: deniedStore,
        }),
      ).rejects.toThrow("Course asset storage failed");
      expect(
        await sql(
          `select count(*) from public.course_versions where course_id='${manifest.course.id}'`,
        ),
      ).toBe("2");
      expect(
        await sql(
          `select active_version_id from public.courses where id='${manifest.course.id}'`,
        ),
      ).toBe(second.versionId);
      await sql(
        `update public.courses set visibility='withdrawn' where id='${manifest.course.id}';`,
      );
      expect((await get(first.versionId)).status).toBe(404);
      expect((await publicStore.download(firstPath)).error).not.toBeNull();
      await sql(
        `update public.courses set visibility='listed' where id='${manifest.course.id}';`,
      );
      expect(
        (
          await admin.update(firstPath, Buffer.alloc(bytes.length, 120), {
            contentType: "text/plain",
          })
        ).error,
      ).toBeNull();
      expect((await get(first.versionId)).status).toBe(503);
      // Replay verifies the remote copy, not only the intact operator mirror.
      manifest.version = "1.0.0";
      await save();
      await expect(importCourse(options)).rejects.toThrow(
        "Course asset storage failed",
      );
      expect((await admin.remove([firstPath])).error).toBeNull();
      expect((await get(first.versionId)).status).toBe(503);
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      if (paths.length) await admin.remove(paths);
      await sql(`begin; set local session_replication_role=replica;
        delete from private.course_imports where version_id in(select id from public.course_versions where course_id='${manifest.course.id}');
        ${["search_documents", "asset_versions", "reference_versions", "item_versions", "lesson_versions", "milestone_versions", "lesson_routes", "item_identities", "lesson_identities", "course_versions", "course_routes"].map((table) => `delete from public.${table} where course_id='${manifest.course.id}';`).join("\n")}
        delete from public.courses where id='${manifest.course.id}'; commit;`);
      await rm(root, { recursive: true, force: true });
    }
  },
  60_000,
);
