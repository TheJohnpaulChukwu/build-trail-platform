# Trusted directory course importer

Stage 1 uses a small operator command: validate a directory, then explicitly publish it to PostgreSQL. This implements the trusted-command scope approved in [decision 0013](0013-study-first-delivery.md). It does not implement the frozen baseline's browser upload service, ZIP extraction, leases or publishing UI.

## Command and supported format

From the application repository:

```sh
# Validation only: no database connection or files written.
npm run course:import -- backend/tests/fixtures/content/two-lessons

# Local publication example; synthetic fixtures are for testing, not real study.
npm run course:import -- path/to/course --publish --expected-active none --local

# A later edition must explicitly name the currently active version UUID.
npm run course:import -- path/to/course --publish --expected-active VERSION_UUID --local
```

`--assets-dir DIRECTORY` overrides `.local/course-assets`. Use the same durable directory on retries and retain it with database backups. Without `--local`, publication requires `BUILDTRAIL_IMPORT_DATABASE_URL` in the trusted operator environment. It must identify an appropriately privileged PostgreSQL connection; never put it in browser configuration or commit it. Apply migrations first. Hosted credentials and invocation do not constitute deployment authorization.

Success prints the course ID, persisted version ID and `published` or `unchanged`. Validation prints the course ID, version label, lesson count and source hash. Errors exit nonzero with the file/line, field or conflicting condition. Do not automatically retry a conflict with a new expected version; inspect the active course first.

The directory contains `manifest.json`, declared lesson/reference Markdown, optional PNG/JPEG/WebP images and declared starter text files. Existing one-lesson and two-lesson fixtures demonstrate the strict schema. The manifest owns stable UUIDs, version labels, milestone order, sections, checklists, reflection prompts, visual/demo data and provenance. There are no per-course code branches. The original 30-lesson course is now packaged separately; see [content preparation and review](../../content/README.md).

Input bounds reuse the established contract: 200 entries including directories, 25 MiB total, 256 KiB manifest, 1 MiB Markdown/starter files, 5 MiB images, 20 megapixels and 10,000 pixels per image side. Regular UTF-8 files only; no BOM, NUL, symlinks, undeclared files, bad hashes or missing files. Use a stable local source directory owned by the operator; do not modify its directory tree during validation. This is not an extraction sandbox for archives or a shared untrusted filesystem.

## Markdown and stored data

The parser uses unified/remark with GFM. It accepts paragraphs, emphasis, strong text, code, lists/task lists, tables, quotations, thematic breaks, links and standalone declared images. Every heading must match a declared section exactly once; sections must contain content, and introductory content must belong to a section. Fenced code comments stay code. Unsupported constructs (including HTML, strikethrough and footnotes) fail instead of disappearing.

Links resolve against the source document directory. Only HTTPS external links without credentials and declared internal files/anchors are accepted. Images must be local, declared and have alternative text; they are decoded under limits and re-encoded without source metadata. The inert AST uses `lesson:UUID#anchor`, `reference:UUID#anchor` and `asset:UUID` destination tokens. A future renderer resolves those within the current course edition; these tokens are not raw browser URLs. The renderer must continue to reject unsafe nodes/URLs rather than trusting arbitrary JSON.

The database retains original Markdown hashes, normalized Markdown, canonical AST/hashes, section block ranges and plain search text. Existing reader tables receive milestones, lessons, items, references and asset metadata. A private frozen `course_imports` row retains the accepted manifest for visual/demo data, authoring provenance and identity history. Reader APIs will project the fields they need; the private table is not exposed to browser roles.

Starter files are inert downloads, stored individually as `text/plain`; the importer never installs or executes them. A bundled starter ZIP and download routes belong with the reader. Source lesson conversion and adaptation reports are separate content preparation, not implicit importer transformations.

## Publication and failure behavior

One PostgreSQL transaction creates the course/version rows, checks historical identities and routes, writes immutable version-owned files, freezes the snapshot and changes the active pointer. A transaction-scoped advisory lock serializes these infrequent operator imports; a course row lock protects publication against other database writers. There is no queue or background job.

- An identical course/version/source retry returns its original version ID, verifies stored file hashes and leaves the active pointer alone, even if a newer edition is active.
- Changed bytes under an existing version label fail. Use a new version label to publish changes; even manifest whitespace changes count as changed source bytes.
- New publication requires an exact expected active version (`none` for a new course). A stale expectation fails without partial database changes.
- Stable IDs cannot move between kinds, parents or courses in importer history. Course and lesson aliases remain reserved. Semantic reuse of the same ID for a different teaching task still requires author review; software cannot infer that intent.
- Existing courses without importer history require an explicit migration; the command does not silently adopt manually seeded content. Withdrawn courses require separate lifecycle handling.
- Existing enrollments and learner work are untouched. Older editions remain readable under existing access rules and retain their own metadata.

Asset paths are `<course UUID>/<version UUID>/<declared path>` beneath the configured asset directory. Files are created exclusively before committing the publication. A failure rolls back database rows but may leave unreferenced files. A lost database response may mean the commit succeeded: rerun the exact command to inspect/replay it, and never delete files merely because a command timed out. Any manual orphan cleanup must first confirm no `asset_versions.storage_path` references the candidate directory. There is deliberately no automatic cleanup job.

This local storage arrangement is sufficient for the trusted importer and local study development. Before online use, stage 4 must choose persistent/shared hosting storage, migrate/verify these files, wire authorized download delivery and exercise database-plus-files backup/restore. A published database snapshot is not yet a deployed reader or a completed public course release.
