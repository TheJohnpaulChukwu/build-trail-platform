# BuildTrail implementation roadmap

This is the live checklist for bounded implementation sections. The [delivery specification](specifications/IMPLEMENTATION_DELIVERY_AND_OPERATIONS.md) remains the detailed baseline. Approved refinements belong in [decision documents](decisions); completed evidence belongs in `BUILD_LOG.md` and verification records.

| Order | Section                          | Current status and next outcome                                                                                                                                                                                                                                                                                                                                           |
| ----- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Foundation PR and CI             | Complete for the backend foundation: PR #1 merged.                                                                                                                                                                                                                                                                                                                        |
| 2     | Content contracts                | Course manifest contracts and fixtures complete; other mutation/import contracts remain later work. PR #2 merged with passing verification.                                                                                                                                                                                                                               |
| 3     | Course database foundation       | Course identities and snapshots complete. Enrollment persistence and durable version pinning are complete. PR #3 merged.                                                                                                                                                                                                                                                  |
| 4     | Learner-save backend             | Start lesson merged in PR #4. Status/review merged in PR #5. Lesson notes merged in PR #6. Reflection answers merged in PR #7. Evidence merged in PR #8. Checklist answers merged in PR #9. Resume/navigation merged in PR #10. Preferences/profile-name saves merged in PR #11. Six read-contract slices identified; workspace descriptor complete locally, five remain. |
| 5     | Staging deployment               | Pending: separate hosted Supabase, deployment/configuration and real OAuth provider checks.                                                                                                                                                                                                                                                                               |
| 6     | Course adaptation and starter    | Pending: original 30-lesson course and portable first-milestone walkthrough.                                                                                                                                                                                                                                                                                              |
| 7     | First frontend slice             | Pending: reader using real lessons, responsive layouts, themes and loading/error states. Parser work precedes rendering.                                                                                                                                                                                                                                                  |
| 8     | Authentication and saved-work UI | Pending: sign-in, tested save APIs, conflict handling, session expiry and draft recovery.                                                                                                                                                                                                                                                                                 |
| 9     | Owner publishing                 | Pending: safe uploads, validation, preview, publication and rollback.                                                                                                                                                                                                                                                                                                     |
| 10    | Completion and release           | Pending: remaining search/visuals, transfers, deletion, recovery, backups, accessibility, performance and pilot evidence.                                                                                                                                                                                                                                                 |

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

Test runtime optimization merged in PR #12: full verification passed in 134.95 seconds with all checks retained. The [read-contract audit](backend-read-audit.md) defines six bounded slices before staging. Workspace descriptor is complete locally; next: one lesson's private state. Five read slices remain before staging.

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
