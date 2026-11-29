# BuildTrail implementation roadmap

This is the live checklist for bounded implementation sections. The [delivery specification](specifications/IMPLEMENTATION_DELIVERY_AND_OPERATIONS.md) remains the detailed baseline. Approved refinements belong in [decision documents](decisions); completed evidence belongs in `BUILD_LOG.md` and verification records.

## Immediate goal: study in BuildTrail

The user-approved [study-first delivery decision](decisions/0013-study-first-delivery.md) replaces backend-first sequencing. Deliver a usable study flow with the existing course, then expand the platform. The full 30-lesson source and starter exist in the source workspace; importing them and building the reader is now the priority.

| Checkpoint                   | Outcome the user can try                                                                  | Completion evidence                                                                                                                                                                                              |
| ---------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1 — next                    | Read preparation and lessons 1–7 in the actual app; navigate lessons and use the starter. | Real content, safe rendering, outline/previous-next/hints/code, working links, keyboard and mobile checks; application builds without parent-folder dependencies.                                                |
| S2                           | Sign in, save work and return to the same lesson.                                         | Real backend integration for completion, notes, checklist, reflections/evidence and resume; reload persistence, privacy, failures/retries/conflicts and draft recovery verified. Add only screen-required reads. |
| S3 — prepare alongside S1/S2 | Open a hosted study version with real login.                                              | Hosting and Supabase configured, one supported OAuth flow verified, backup/recovery path and browser smoke test; deploy only with explicit authorization. Local study is not blocked by provider setup.          |
| S4                           | Study the complete existing 30-lesson course.                                             | All five milestones, preparation/references/starter and learning prompts preserved; reading preferences and saved-work flows usable across the course.                                                           |

S1 is an early usable preview, not a reduction of the course to seven lessons. Deliver remaining lessons in order while the user studies. Full custom visuals/demos and general platform administration do not block first use. Estimate dates after the first reader increment and deployment prerequisites are checked, rather than treating an unmeasured weeks-long estimate as a commitment.

## Longer-term goals

| Area                              | Deferred deliverable                                                                                                                                                  |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Course administration             | Owner uploads, validation reports, previews, publication/rollback UI and durable operation management. Use an explicit trusted import for the known course initially. |
| Discovery and library             | General catalogue pagination, richer multi-course My Learning, archived-work browser and additional-course authoring tools.                                           |
| Enhanced learning                 | Full search, bespoke per-lesson visuals, three interactive demonstrations and further UX polish.                                                                      |
| Data lifecycle and public release | User-facing import/export, automated deletion/recovery, broader operational hardening and public-pilot acceptance evidence.                                           |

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

The [read-contract audit](backend-read-audit.md) remains a gap inventory, not a pre-staging gate. Workspace reads merged in PR #13. Build remaining lesson/content reads with the screens that need them; defer general discovery/dashboard/archive packages. **Next bounded slice: S1, the real-course reader and first-milestone content.**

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
