import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import pg from "pg";
import {
  contentIdentities,
  manifestSchema,
  validateIdentityHistory,
} from "../../../shared/contracts/content/manifest.js";
import { hash, validateCourseDirectory } from "./bundle.js";
/** A trusted remote store must create immutable objects and verify persisted bytes. */
export interface ImportAssetStore {
  write(path: string, bytes: Buffer, mediaType: string): Promise<void>;
  verify(path: string, bytes: number, sha256: string): Promise<void>;
}
export interface ImportOptions {
  assetStore?: ImportAssetStore;
  directory: string;
  databaseUrl: string;
  assetsDirectory: string;
  expectedActive: string | null;
}
export interface ImportResult {
  courseId: string;
  versionId: string;
  status: "published" | "unchanged";
}

/** Trusted operator command. Database publication is atomic; immutable local files
 * and optional remote objects are written and verified first. A failed/ambiguous
 * commit may leave unreferenced files, never a public version pointing at partially
 * written files. Never delete on timeout. */
export async function importCourse(
  options: ImportOptions,
): Promise<ImportResult> {
  const bundle = await validateCourseDirectory(options.directory);
  const manifest = bundle.manifest;
  const course = manifest.course;
  const client = new pg.Client({
    connectionString: options.databaseUrl,
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  try {
    await client.query("begin");
    await client.query("set local lock_timeout = '10s'");
    await client.query("set local statement_timeout = '30s'");
    // Imports are infrequent operator work. One lock makes identity-history and
    // alias checks safe across simultaneous new courses without a worker system.
    await client.query("select pg_advisory_xact_lock(20261209, 1)");
    const existing = await client.query<{
      id: string;
      source_hash: string;
      state: string;
    }>(
      "select id, source_hash, state from public.course_versions where course_id=$1 and version_label=$2",
      [course.id, manifest.version],
    );
    const version = existing.rows[0];
    if (version) {
      if (
        version.source_hash !== bundle.sourceHash ||
        version.state !== "published"
      )
        throw new Error(
          "Version already exists with different content or publication state; use a new version label",
        );
      const receipt = await client.query(
        "select 1 from private.course_imports where version_id=$1",
        [version.id],
      );
      if (!receipt.rowCount)
        throw new Error("Existing version was not created by this importer");
      const files = await client.query<{
        storage_path: string;
        sha256: string;
        bytes: number;
      }>(
        "select storage_path, sha256, bytes from public.asset_versions where version_id=$1",
        [version.id],
      );
      for (const file of files.rows) {
        if (
          hash(
            await readFile(join(options.assetsDirectory, file.storage_path)),
          ) !== file.sha256
        )
          throw new Error(
            "Stored asset hash mismatch; restore the accepted files before retrying",
          );
        await options.assetStore?.verify(
          file.storage_path,
          file.bytes,
          file.sha256,
        );
      }
      await client.query("commit");
      return {
        courseId: course.id,
        versionId: version.id,
        status: "unchanged",
      };
    }
    const current = await client.query<{
      active_version_id: string | null;
      visibility: string;
    }>(
      "select active_version_id, visibility from public.courses where id=$1 for update",
      [course.id],
    );
    if ((current.rows[0]?.active_version_id ?? null) !== options.expectedActive)
      throw new Error(
        "Active version changed; inspect the course and retry with its current version ID",
      );
    if (current.rows[0]?.visibility === "withdrawn")
      throw new Error("Withdrawn course cannot be published by the importer");
    const history = await client.query<{ manifest: unknown }>(
      "select manifest from private.course_imports",
    );
    const manifests = history.rows.map((row) =>
      manifestSchema.parse(row.manifest),
    );
    if (
      current.rowCount &&
      !manifests.some((item) => item.course.id === course.id)
    )
      throw new Error(
        "Existing course has no trusted import history; explicit migration is required",
      );
    if (
      validateIdentityHistory(manifest, manifests.flatMap(contentIdentities))
        .length
    )
      throw new Error(
        "Content identity was previously assigned to a different kind, course or parent",
      );
    const versionId = randomUUID();
    await client.query(
      "insert into public.courses(id,slug) values($1,$2) on conflict(id) do nothing",
      [course.id, course.slug],
    );
    const route = await client.query<{ course_id: string }>(
      "select course_id from public.course_routes where slug=$1",
      [course.slug],
    );
    if (route.rows[0] && route.rows[0].course_id !== course.id)
      throw new Error("Course slug belongs to another course");
    await client.query(
      "update public.course_routes set is_canonical=false where course_id=$1",
      [course.id],
    );
    await client.query(
      "insert into public.course_routes(slug,course_id,is_canonical) values($1,$2,true) on conflict(slug) do update set is_canonical=true",
      [course.slug, course.id],
    );
    const metadata = {
      learningOutcomes: course.learningOutcomes,
      tools: course.tools,
      estimatedHours: course.estimatedHours,
    };
    await client.query(
      `insert into public.course_versions(id,course_id,version_label,source_hash,manifest_hash,title,summary,language,prerequisites,metadata)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        versionId,
        course.id,
        manifest.version,
        bundle.sourceHash,
        bundle.manifestHash,
        course.title,
        course.summary,
        course.language,
        JSON.stringify(course.prerequisites),
        JSON.stringify(metadata),
      ],
    );
    await client.query(
      "insert into private.course_imports(version_id,manifest) values($1,$2)",
      [versionId, JSON.stringify(manifest)],
    );
    for (const [position, milestone] of manifest.milestones.entries()) {
      await client.query(
        "insert into public.milestone_versions(version_id,course_id,milestone_id,title,position) values($1,$2,$3,$4,$5)",
        [versionId, course.id, milestone.id, milestone.title, position],
      );
    }
    for (const [position, lesson] of manifest.lessons.entries()) {
      const document = bundle.lessons[position]!;
      const milestone = manifest.milestones.find((item) =>
        item.lessonIds.includes(lesson.id),
      )!;
      await client.query(
        "insert into public.lesson_identities(course_id,lesson_id) values($1,$2) on conflict do nothing",
        [course.id, lesson.id],
      );
      const route = await client.query<{ lesson_id: string }>(
        "select lesson_id from public.lesson_routes where course_id=$1 and slug=$2",
        [course.id, lesson.slug],
      );
      if (route.rows[0] && route.rows[0].lesson_id !== lesson.id)
        throw new Error("Lesson slug belongs to another lesson");
      await client.query(
        "insert into public.lesson_routes(course_id,slug,lesson_id) values($1,$2,$3) on conflict do nothing",
        [course.id, lesson.slug, lesson.id],
      );
      await client.query(
        `insert into public.lesson_versions(version_id,course_id,lesson_id,milestone_id,slug,title,position,required,body_markdown,content_hash,section_mapping,canonical_ast,ast_hash)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          versionId,
          course.id,
          lesson.id,
          milestone.id,
          lesson.slug,
          lesson.title,
          position,
          lesson.required,
          document.body,
          document.sourceHash,
          JSON.stringify(document.mapping),
          JSON.stringify(document.ast),
          document.astHash,
        ],
      );
      const items = [
        ...lesson.sections.map((item, position) => ({
          id: item.id,
          kind: "section",
          label: item.heading,
          anchor: item.anchor,
          position,
        })),
        ...lesson.checklist.map((item, position) => ({
          id: item.id,
          kind: "checklist",
          label: item.label,
          anchor: null,
          position,
        })),
        ...lesson.reflections.map((item, position) => ({
          id: item.id,
          kind: "reflection",
          label: item.prompt,
          anchor: null,
          position,
        })),
      ];
      for (const item of items) {
        await client.query(
          "insert into public.item_identities(course_id,lesson_id,item_id,kind) values($1,$2,$3,$4) on conflict do nothing",
          [course.id, lesson.id, item.id, item.kind],
        );
        await client.query(
          "insert into public.item_versions(version_id,course_id,lesson_id,item_id,kind,label,position,anchor) values($1,$2,$3,$4,$5,$6,$7,$8)",
          [
            versionId,
            course.id,
            lesson.id,
            item.id,
            item.kind,
            item.label,
            item.position,
            item.anchor,
          ],
        );
      }
      await client.query(
        "insert into public.search_documents(version_id,course_id,document_id,kind,lesson_id,title,plain_text) values($1,$2,$3,'lesson',$3,$4,$5)",
        [versionId, course.id, lesson.id, lesson.title, document.plainText],
      );
    }
    for (const [position, reference] of manifest.references.entries()) {
      const document = bundle.references[position]!;
      await client.query(
        `insert into public.reference_versions(version_id,course_id,reference_id,slug,title,body_markdown,content_hash,anchors,canonical_ast,ast_hash)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          versionId,
          course.id,
          reference.id,
          reference.slug,
          reference.title,
          document.body,
          document.sourceHash,
          JSON.stringify(reference.sections.map((item) => item.anchor)),
          JSON.stringify(document.ast),
          document.astHash,
        ],
      );
      await client.query(
        "insert into public.search_documents(version_id,course_id,document_id,kind,reference_id,title,plain_text) values($1,$2,$3,'reference',$3,$4,$5)",
        [
          versionId,
          course.id,
          reference.id,
          reference.title,
          document.plainText,
        ],
      );
    }
    for (const asset of bundle.assets) {
      const storagePath = `${course.id}/${versionId}/${asset.path}`;
      const destination = join(options.assetsDirectory, storagePath);
      await mkdir(dirname(destination), { recursive: true });
      await writeFile(destination, asset.bytes, { flag: "wx", mode: 0o600 });
      await options.assetStore?.write(storagePath, asset.bytes, asset.mime);
      await client.query(
        "insert into public.asset_versions(version_id,course_id,asset_id,storage_path,media_type,bytes,sha256,purpose) values($1,$2,$3,$4,$5,$6,$7,$8)",
        [
          versionId,
          course.id,
          asset.id,
          storagePath,
          asset.mime,
          asset.bytes.length,
          hash(asset.bytes),
          asset.purpose,
        ],
      );
    }
    await client.query(
      "update public.course_versions set state='ready' where id=$1",
      [versionId],
    );
    await client.query(
      "update public.course_versions set state='published', published_at=now() where id=$1",
      [versionId],
    );
    await client.query(
      "update public.courses set slug=$2,active_version_id=$3,updated_at=now() where id=$1",
      [course.id, course.slug, versionId],
    );
    await client.query("commit");
    return { courseId: course.id, versionId, status: "published" };
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }
}
