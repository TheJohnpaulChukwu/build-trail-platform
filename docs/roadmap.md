# BuildTrail implementation roadmap

This is the live checklist for bounded implementation sections. The [delivery specification](specifications/IMPLEMENTATION_DELIVERY_AND_OPERATIONS.md) remains the detailed baseline. Approved refinements belong in [decision documents](decisions); completed evidence belongs in `BUILD_LOG.md` and verification records.

## Immediate goal: import courses and study in BuildTrail

The user-approved [study-first delivery decision](decisions/0013-study-first-delivery.md) prioritizes a reusable platform flow: **import a supported course → browse/read → study/save → resume**. Course length is data, not a sequence of platform implementation milestones. Reuse the existing backend and build only the missing capabilities needed for that flow.

| Stage                 | Deliverable                                                                       | Completion evidence                                                                                                                                                                                            |
| --------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 — Import courses    | Reusable trusted import command and existing-course conversion.                   | Supported-format validation, stable course/version IDs, safe publication/repeat/failure behavior, no per-course implementation changes. Content conversion/validation is tracked separately within this stage. |
| 2 — Read and navigate | Shared reader and first usable study checkpoint.                                  | Course selection, outline, lesson navigation, hints, readable code, references/starter downloads, safe rendering and mobile/keyboard checks.                                                                   |
| 3 — Save and resume   | Login, progress, notes, checklists, reflections/evidence, preferences and resume. | Existing API integration with reload persistence, privacy, save/error states, retries, conflict handling and draft recovery verified.                                                                          |
| 4 — Use it online     | Hosted application and verified end-to-end study flow.                            | Real OAuth, accessibility checks, fixes and practical backup/recovery; hosting preparation starts alongside earlier stages. Deploy only with explicit authorization.                                           |

**Budget:** target $0/month using free hosting/database/storage allowances. Do not provision a paid service or upgrade without explicit approval. Verify actual quotas during hosting preparation; local content preparation incurs no hosting charge.

**Timing is unresolved.** The user accepted this four-stage direction but explicitly rejected the proposed 25–45-hour/35-hour-midpoint timeline. Those numbers are not agreed estimates or commitments. Do not substitute another unsupported calendar range. Report implementation evidence and remaining work before proposing a revised estimate.

The initial upload mechanism is a documented trusted command accepting the supported format. A browser upload screen is not required for first use. The importer must not be a hardcoded one-off seed for the rate-limiter course. Test with that course and a differently sized synthetic course. Import the full 30-lesson course once its bundle validates; no separate milestone exists for adding the remaining lessons.

## Reader delivery steps

The user requested small, separately reviewable steps. Work on one bounded step at a time; frontend setup does not include the design or study screens.

1. **Frontend setup:** app framework, strict types, local server, routing, API connection and build/test configuration. Implemented in [decision 0015](decisions/0015-frontend-setup.md); verification recorded in BUILD_LOG.md. The user-approved folder separation is recorded in [decision 0016](decisions/0016-repository-modules.md).
2. **Design foundation:** review the supplied Designed to Scale lesson reference, define theme/type/spacing, and show a real-content desktop/mobile visual slice. The owner accepted A refined as the working foundation in [decision 0017](decisions/0017-design-foundation.md); applied to React, with visual refinement deferred and the latest browser validation still pending.
3. **Reading APIs:** course list, outline, lesson and reference reads using existing access/version rules. Implemented in [decision 0018](decisions/0018-public-reading-apis.md); verification recorded in BUILD_LOG.md.
4. **Course navigation:** implemented course selection, milestone outline, edition-pinned direct links and previous/next controls. Automated and real desktop/API checks pass; mobile verification completed with the lesson reader (see BUILD_LOG.md).
5. **Lesson reader:** implemented safe content rendering, code copy/wrap, authored hints, references, full/stage reading and reading controls. Real course/API and desktop/320px/390px checks recorded in BUILD_LOG.md. Image delivery and diagrams remain subsequent slices.
6. **Starter downloads:** implemented edition-pinned individual files, a ZIP preserving folders, course overview controls and authored asset links. Local integrity/access/browser checks are recorded in BUILD_LOG.md; hosted persistent storage remains stage 4.
7. **Study checkpoint:** local reading validated across all 30 lessons, 11 references, 94 internal links and 11 starter downloads. Fixed next-lesson scroll/focus, browser titles and duplicate reference titles. Desktop/mobile, keyboard and real API outage/retry checks recorded in BUILD_LOG.md; formal screen-reader, real-device and browser-zoom audits remain release checks.
8. **Diagrams:** implemented reusable process flows, scenario comparisons and state traces across all 30 rate-limiter lessons, with mobile layouts and text/data alternatives. Course edition 1.1.1 preserves existing lesson IDs and bodies. Interactive simulations are the next slice.
9. **One interactive example:** implemented a lazy-loaded token-bucket demonstration in lessons 11–12: Step/Reset, unit/weighted presets, custom requests/time, exact bounded arithmetic and selectable history. Verification recorded in BUILD_LOG.md. Next main platform task: login and saved work.
10. **Login and saved work:** the sign-in/session and lesson progress foundations are followed by the six locally completed saved-work tasks in [decision 0022](decisions/0022-saved-study-work.md): checklists, notes/draft recovery, reflections/evidence, preferences/outline/resume, course summary/Continue, and integrated verification. [Verification and boundaries](verification/saved-study-work/README.md) record reload persistence, privacy, retries/conflicts and browser checks. These new commits are local and await review/push/deployment authorization.
11. **Online use:** the earlier release is live with Vercel, Supabase database/Auth/private Storage and Google/GitHub login, as recorded in the [development handoff](release/development-chat-handoff.md). This does not mean the new saved-work UI is deployed. Remaining work is hosted recovery/backup verification, broader accessibility/download checks, Google branding verification and reviewed CI/CD activation. Coordinate deployments with the owner.

The specific visual reference is https://designed-to-scale.vercel.app/#/latency-throughput/4. The owner emphasized diagrams and graphics as part of teaching, beyond matching colours. Avoid custom animation for every lesson; preserve the agreed first-reader checkpoint and add reusable visuals in the subsequent slices.

## Separate content preparation track

The existing source course and starter are available. Convert/package them into the supported manifest/content format with stable IDs, provenance, preserved teaching material and verified links/assets. Runtime/build must not depend on the parent workspace. Selected lessons may exercise the reader during development; they do not limit the delivered platform to seven lessons.

Estimate content conversion and QA separately from platform work. Lesson volume affects validation, import and performance within supported limits; new content types or custom demonstrations are separate capability work. Do not promise a date from lesson count or an unmeasured weeks-long estimate. The delivery estimate must cover importer, reader, saved-work UI, deployment and verification, plus a clearly separated content-preparation estimate.

## Deployment automation follow-up

The [CI/CD implementation plan](runbooks/ci-cd-plan.md) defines tested-main deployment to the existing single production environment, ordered database migrations and independent course publication. Existing CI runs tests; automatic production deployment is not yet implemented or enabled. Implement after release PR #29, with recovery prerequisites and owner review before activation.

## Longer-term goals

**Documentation site (owner-approved):** A separate Fumadocs module now connects six repository guides and supports local preview/static builds. Browser-based static search, desktop/mobile smoke checks and a dedicated static-build/search/link CI job are implemented. It is not the learner app framework. See [decision 0019](decisions/0019-documentation-site.md).

**Visual direction (2026-11-29):** The owner selected A refined: graphite/teal, clear sans-serif typography, 18px lesson text and prominent explanatory diagrams. Applied to the frontend as the working foundation; revisit polish later. Design foundation merged in PR #17. Course navigation follows the reading API slice.

| Area                              | Deferred deliverable                                                                                                                                                                                                  |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Course administration             | Owner uploads, validation reports, previews, publication/rollback UI and durable operation management. A supported-format trusted import command is included in stage 1; the browser administration UI follows later. |
| Discovery and library             | General catalogue pagination, richer multi-course My Learning, archived-work browser and advanced course-authoring tools; basic selection of imported courses is included in stage 2.                                 |
| Enhanced learning                 | Full search, bespoke per-lesson visuals, three interactive demonstrations and further UX polish.                                                                                                                      |
| Data lifecycle and public release | User-facing import/export, automated deletion/recovery, broader operational hardening and public-pilot acceptance evidence.                                                                                           |

Deferral does not remove privacy, safe saves, basic accessibility or backup needs from shipped features. The full release specification still governs the eventual public platform.

## Completed foundation

PRs #1–#11 delivered backend foundation, content/enrollment storage and learner/account saves. PR #12 reduced full verification to about 2m15s. PR #13 added the private workspace descriptor; its full suite passed in about 2m20s. Reuse this foundation in the study UI rather than rebuilding it.

## Enrollment foundation acceptance checklist

- [x] Add protected enrollment storage with a durable published-edition pin and same-snapshot navigation references.
- [x] Prove existing learners keep their pin when a new edition becomes active.
- [x] Verify real database constraints and A/B/owner/anonymous access, including deleting and unlinked accounts.
- [x] Verify fresh/upgrade application, unchanged existing data and reproducible generated types.
- [x] Complete independent review, full verification, documentation and local commit.

The approved product rule is that existing learners keep their edition. See [enrollment version pinning](decisions/0004-enrollment-version-pinning.md). This section does not add a learner-facing enroll/save endpoint or UI.

## Execution loop

Single-agent mode is the default: one agent performs coding, testing and self-review in separate passes, then commits verified work. Keep meaningful failing-test evidence for behavior changes and all existing integration, database, coverage and verification requirements. Self-review is not independent review. The previous multi-agent workflow and role definitions remain available only on explicit user request; see `AGENTS.md` for switching and coordination rules.

Continue without asking about routine choices within the approved section. Stop for a material product ambiguity or missing external input, and report recurring blockers after three unsuccessful repair rounds. Pushing, merging and deployment require the authorization defined in `AGENTS.md`; this checklist does not grant it.

The [read-contract audit](backend-read-audit.md) remains a gap inventory, not a pre-staging gate. Workspace reads merged in PR #13. Build remaining lesson/content reads with the screens that need them; defer general discovery/dashboard/archive packages. **Stage 1 importer and the complete local study-course bundle are implemented; stage 2 delivers the shared reader.**

## Start lesson acceptance checklist

- [x] Start a matching published lesson, creating the learner's enrollment and in-progress record together.
- [x] Preserve existing edition pins and completed lessons; save resume position and activity.
- [x] Make repeated and simultaneous requests safe, with receipt replay and epoch checks.
- [x] Enforce account access, usage limits, rate limits and strict HTTP/RPC contracts.
- [x] Verify upgrades, fresh migrations, real API concurrency, independent review and full checks.
- [x] Update the schema guide, verification instructions and build log; commit locally.

## Lesson status and review acceptance checklist

- [x] Set/reverse completion and set review flags while preserving independent fields and edition pins.
- [x] Compare epoch and whole-record revision; make retries and no-ops safe.
- [x] Permit retained private edits after withdrawal while denying unreadable completion.
- [x] Enforce account access, quotas, shared rate budgets and strict HTTP/RPC contracts.
- [x] Complete fresh/upgrade checks, controlled concurrency, full verification and self-review.
- [x] Update documentation and build log; commit locally.

## Lesson notes acceptance checklist

- [x] Save exact Unicode text and empty notes with strict size limits and private reads.
- [x] Enforce epoch/note revisions, safe retries, byte/record quotas and retained editions.
- [x] Verify maximum escaped bodies through real authenticated Data API calls.
- [x] Complete focused tests, concurrency, migrations, full verification and self-review.
- [x] Update documentation/build log and commit locally.

## Reflection answers acceptance checklist

- [x] Save exact private text for a reflection item in its enrolled lesson edition.
- [x] Reject wrong-kind/cross-lesson items and preserve independent answer revisions.
- [x] Preserve epoch/retry, text/record quota, withdrawal and privacy guarantees.
- [x] Verify real API boundaries, cross-kind quotas, concurrency, migrations and full checks.
- [x] Complete self-review, documentation/build log and local commit.

## Lesson evidence acceptance checklist

- [x] Save/read/edit/clear private plain text independently of notes and completion.
- [x] Preserve enrolled editions, retained edits, epoch/CAS and safe retries.
- [x] Enforce shared text/record quotas and private access through real API tests.
- [x] Verify concurrency, fresh/upgrade migrations, generated types and full checks.
- [x] Complete self-review, documentation/build log and local commit.

## Checklist answers acceptance checklist

- [x] Save one explicit boolean per checklist item, including false as a persisted value.
- [x] Enforce item kind/lesson/edition identity and independent per-item revisions.
- [x] Preserve completion, private access, epoch/retry rules and shared record quotas.
- [x] Verify independent-item/CAS/quota/deletion races, migrations and full checks.
- [x] Complete self-review, documentation/build log and local commit.

## Resume and navigation acceptance checklist

- [x] Save readable pinned lesson/section and DB activity without creating progress.
- [x] Save distinct bounded expanded milestones with navigation CAS and no-op handling.
- [x] Preserve edition, epoch/retry, privacy, quota and independent-record guarantees.
- [x] Verify real boundary and controlled concurrency cases.
- [x] Complete fresh/upgrade checks, generated types, full verification and self-review.
- [x] Update documentation/build log and commit locally.

## Account settings acceptance checklist

- [x] Patch allowlisted preferences with whole-record CAS, defaults and no-op handling.
- [x] Save exact nullable names with Unicode bounds and last-committed behavior.
- [x] Preserve privacy, receipt/rate rules and all course data/quota counters.
- [x] Verify controlled account-save/deletion lock orderings.
- [x] Complete fresh/upgrade checks, generated types, full verification and self-review.
- [x] Update documentation/build log and commit locally.

## Workspace read acceptance checklist

- [x] Return self-only exact revision strings, durable pin and nullable navigation state.
- [x] Return virtual defaults only for listed active published courses without writing data.
- [x] Retain own withdrawn-course workspace without granting content access or owner bypass.
- [x] Deny inactive/incomplete/unlinked accounts and keep private responses no-store.
- [x] Verify real reads, native core, grants, forward migrations/types and complete checks.
- [x] Complete self-review, documentation and local commit.

## Course importer acceptance checklist

- [x] Validate reusable directory bundles, Markdown, links, assets and stable identities.
- [x] Publish atomically, reject stale/changed updates and safely replay identical imports.
- [x] Preserve existing learner edition pins and historical course/lesson routes.
- [x] Document the trusted command and local file storage boundaries.
- [x] Finish final verification and self-review of the importer (410 unit/integration tests; full verification passed).
- [x] Convert and validate the original 30-lesson course separately; preserve teaching content and provenance.

The importer implementation is described in [decision 0014](decisions/0014-trusted-course-importer.md). The complete bundle and adaptation evidence are in [content/README.md](../content/README.md). Next: build the shared reader; public distribution terms remain a release input.
