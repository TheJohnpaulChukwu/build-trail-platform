# Public course reading APIs

## Scope

Reader step 3 adds validated public reads for the course list, course-route lookup, explicit-version outline, one lesson and one reference. Reuse the existing PostgreSQL tables and RLS through the Supabase Data API; no migration, new package or administrative credential is needed. These are backend capabilities for the upcoming navigation/reader UI, not a connected study screen.

## HTTP contracts

All routes use GET under `/api/v1/content`, return JSON, and currently use `Cache-Control: no-store` so withdrawn content is not deliberately retained in an HTTP cache. Unknown/duplicate query parameters, invalid UUIDs/slugs, overlong URLs and out-of-range limits return 400; other methods return 405 with `Allow: GET`. Missing/unreadable content returns the same generic 404. Provider failures, timeout and invalid stored responses return 503 without internal error text. Request IDs and completion logging use the existing server boundary; queries are not logged.

| Route        | Query                                                        | Response                                                                                                                               |
| ------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `/courses`   | Optional `limit` (default 20, max 50), `after` (course UUID) | `{courses, nextCursor}`; each course has stable ID, canonical slug and active-edition metadata                                         |
| `/course`    | `slug`                                                       | Canonical course descriptor and active-edition metadata, resolving historical course slugs                                             |
| `/outline`   | `courseId`, `versionId`                                      | Version-bound ordered milestones, lesson summaries and reference summaries                                                             |
| `/lesson`    | `courseId`, `versionId`, `slug`                              | Stable lesson identity, canonical edition-specific slug, AST, section mapping and public section/checklist/reflection item definitions |
| `/reference` | `courseId`, `versionId`, `slug`                              | Stable reference identity, title, anchors and AST from that edition                                                                    |

Executable contracts live in `shared/contracts/content/read.ts`. UUID query values are normalized to lowercase. Catalogue pages use immutable course UUID ordering and a UUID cursor, so title edits cannot move a course across the cursor. It is live pagination, not a frozen snapshot across publication/withdrawal events; refresh from the first page for a new catalogue view. This is basic course selection, without search/filtering or a My Learning dashboard.

## Authorization and version behavior

These endpoints always use the public project identity, even if the request contains a session token. They return only publicly readable content. The owner cannot use these routes to preview drafts or bypass withdrawal; owner preview remains a separate capability. No learner records, account state, storage paths or private import manifest are selected.

Course lookup supplies the current active edition. The client must choose its course session pin once: an existing learner uses the merged workspace descriptor's saved edition, while a visitor/new learner can use the active edition. Every content request explicitly carries that pin; the server never substitutes the latest edition. Reading does not create an enrollment or modify saved work.

An outline is one embedded Data API query and visibility snapshot. Lessons/references and their child data are constrained to one course/version. Lesson route resolution maps a historical slug to the stable lesson ID, then reads that lesson in the requested edition. If the stable lesson is absent there, return 404. Publication between route resolution and the body read cannot change immutable version data; withdrawal is checked again by RLS on the body read. A response already in flight when withdrawal occurs is not retroactively revoked.

## Content safety and boundaries

The importer and read adapter share runtime validation of the existing inert AST, including supported block/inline nodes, internal resource links and HTTPS external links. Unknown fields/nodes and unsafe destinations fail closed. Structural depth, node and byte bounds are checked before recursive validation. Section ranges must match AST headings and public section items; no uploaded HTML/code executes here. Rendering and external-link behavior remain frontend responsibilities.

This slice returns the existing stored public lesson data. Stage/role assignments, visual/demo presets and other teaching manifest metadata are not exposed from the private import manifest. When staged reading and diagrams are connected, add a reviewed public metadata projection rather than exposing that private record wholesale. Asset downloads, search, private per-lesson state, account cache disposal and saved-work UI remain separate roadmap work.

## Verification

See [verification instructions](../verification/reading-apis/README.md) and BUILD_LOG.md for actual results. The tests import a real synthetic two-lesson bundle, publish a renamed second edition, and exercise HTTP through the actual local Data API. Unit tests target strict query/AST validation and provider/HTTP failures. No frontend layout change is included, so no new design screenshot is applicable.

## Lesson reader teaching projection

The lesson reader now adds `teaching: [{sectionId, stage, role}]` to a lesson response. The narrowly scoped `read_lesson_teaching` RPC projects only these author-supplied labels from the immutable import manifest. It requires matching course/version/lesson IDs, a published requested edition, a listed course and a published active edition; there is no owner bypass. The private manifest and paths remain inaccessible. The Supabase wrapper sets no-store headers and grants only execution to anonymous/authenticated callers. Missing/unreadable content returns null; legacy published content without an import manifest returns an empty label array and remains available in full-reading mode.

The API reads labels after the body and rejects unavailable or invalid metadata. A withdrawal between those reads fails closed. Shared validation requires a nonempty label projection to cover every mapped section exactly once. Five additive single-statement migrations install the private function and public adapter/grants; apply migrations before deploying the updated backend. No published lesson bodies or importer records are rewritten.

The frontend renders inert AST nodes, preserves edition IDs in internal links, and exposes full/stage reading, authored hint disclosures, code copy/wrap, font/size controls and reference pages. Reading choices are currently in-session UI state, not account saves. Asset delivery/downloads and diagrams remain separate slices; unavailable assets are explicitly labelled rather than given fabricated URLs.
