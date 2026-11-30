# Public course reading APIs

## Scope

Reader step 3 adds validated public reads for the course list, course-route lookup, explicit-version outline, one lesson and one reference. Reuse the existing PostgreSQL tables and RLS through the Supabase Data API; no migration, new package or administrative credential is needed. These are backend capabilities for the upcoming navigation/reader UI, not a connected study screen.

## HTTP contracts

The five reading routes use GET under `/api/v1/content`, return JSON, and currently use `Cache-Control: no-store` so withdrawn content is not deliberately retained in an HTTP cache. Unknown/duplicate query parameters, invalid UUIDs/slugs, overlong URLs and out-of-range limits return 400; other methods return 405 with `Allow: GET`. Missing/unreadable content returns the same generic 404. Provider failures, timeout and invalid stored responses return 503 without internal error text. Request IDs and completion logging use the existing server boundary; queries are not logged.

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

The frontend renders inert AST nodes, preserves edition IDs in internal links, and exposes full/stage reading, authored hint disclosures, code copy/wrap, font/size controls and reference pages. Reading choices are currently in-session UI state, not account saves. Starter delivery is described below. Image delivery remains a separate slice; unavailable images are explicitly labelled rather than given fabricated URLs.

## Starter downloads

The reader now uses three additional GET endpoints under `/api/v1/content`:

| Route      | Query                              | Response                                                                             |
| ---------- | ---------------------------------- | ------------------------------------------------------------------------------------ |
| `/starter` | `courseId`, `versionId`            | Edition label and file IDs, relative paths, sizes and SHA-256 checksums              |
| `/file`    | `courseId`, `versionId`, `assetId` | Individual starter file as a `text/plain` attachment                                 |
| `/archive` | `courseId`, `versionId`            | `starter-{version}.zip`, rooted at the starter directory and preserving nested paths |

They share the existing public identity, RLS, strict query validation, no-store headers and generic 400/404/503 handling. Each request reads published-version metadata in one embedded query; retained published editions remain downloadable while the course is publicly readable. In-flight responses cannot be revoked after withdrawal. No new database function, schema or dependency is introduced.

The server resolves files from the importer’s operator-owned directory, verifies containment, regular-file size and SHA-256 before returning bytes, and never accepts a caller-supplied filesystem path. The directory must not be writable by untrusted users. Inventories expose only starter-relative paths, not storage locations. File/aggregate limits match the importer: 1 MiB per file, 150 files and 25 MiB in total. ZIP entries are uncompressed, deterministic and preserve bytes; executable permission bits are not set, so run shell scripts with `sh`/`bash` as instructed by the course.

Set `BUILDTRAIL_ASSETS_DIRECTORY` to the same directory passed to `course:import --assets`. Local/test default to `.local/course-assets`; hosted environments require explicit configuration and durable storage accessible to the server. Missing storage or corrupt files return 503. This implements local delivery; persistent hosted asset storage remains part of the online-use stage, without provisioning a paid service.

The course overview lists starter files and the complete ZIP. Authored `asset:` links download individual starter files using the same edition pin. The browser validates response status/type before saving and shows pending/error/retry feedback. Image delivery remains separate. Downloads do not execute course code, enroll learners or change saved progress.

## Authored explanatory diagrams

The existing teaching projection now includes each section's `visuals`; no extra endpoint or database round trip is added. Apply `20261211010000_lesson_visual_projection.sql` before the new API/frontend. It replaces only the private projection function, preserves its visibility predicates and grants, and whitelists visual fields without exposing the private manifest or provenance.

A shared bounded discriminated union validates importer and reader data: existing `state-ledger`, plus `process-flow`, `comparison` and `state-trace`. Unknown renderers, executable fields, invalid scales, duplicate IDs and mismatched section attachments are rejected. A lesson contains at most ten visuals. Renderers are shipped React code; imports supply inert data only. Stage filters and hint disclosures also control their diagrams. Text alternatives and equivalent semantic tables are available through a keyboard-operable disclosure; colour is not the sole decision signal.

Rate-limiter edition 1.1.1 adds thirty concept-specific explanatory diagrams and retains its thirty evidence ledgers. Lesson IDs, original bodies and starter files are unchanged; the provenance report identifies every authored addition. The initial local 1.1.0 review edition is retained after a response-branch clarification in 1.1.1. Publish a new edition through the trusted importer with the current `--expected-active` ID; never overwrite a published edition. Existing pinned editions continue to render their own visuals. Static diagrams are delivered here; interactive simulations and learner saves remain later slices.

## Token-bucket teaching demonstration

The existing section projection additionally exposes `demos` as an allowlisted array of `{id, sectionId, preset}`. Apply migration `20261212010000_lesson_demo_projection.sql` before updating the API/frontend. The importer and reader share the existing demo registry and reject unknown presets, extra fields, duplicate bindings and mismatched sections. The public visibility/retained-edition checks remain unchanged; no extra RPC, endpoint or browser database write is introduced.

Course edition 1.2.0 binds `token-bucket` / `unit` to lesson 11 and `token-bucket` / `weighted` to lesson 12. Original bodies, IDs, diagrams and starter files are unchanged. The provenance report records these two additions. Older pinned editions do not acquire the new demo. Other registered demo families show an explicit unavailable message until implemented; there is no arbitrary imported code execution.

The frontend lazy-loads one teaching model. It uses integer milliseconds and 100,000 units/token, with exact integer refill increments for supported rates; displayed values round to three decimals and never decide admission. Capacity is 1–100 whole tokens, rate 0.01–100 tokens/second (two decimals), request cost a whole 1–capacity, and advances 0–600 seconds (three decimals). Maximum time is 86,400 seconds, with 200 events before Reset. New clients start full; rejection keeps the refilled balance and timestamp. Clock advances show projected refill without committing client state. Unit/weighted presets and custom A/B requests exercise the same reducer.

Step and Reset, labelled custom inputs, errors, event history and before/after bars work without autoplay or animation. Selecting a history event changes its highlighted row and diagram. Preset/configuration changes explicitly reset the trace; navigation or hiding the section may discard the in-memory experiment. This is labelled teaching content, not execution/grading of learner code, durable progress or a replacement for the learner's Python tests. No saving or external service is added.
