# Saved study work verification

The six-task batch is implemented and verified locally on `feature/saved-study-work`. It is not pushed or deployed. Decisions are in [0022](../../decisions/0022-saved-study-work.md); per-task counts and failed-then-fixed checks are in [BUILD_LOG.md](../../../BUILD_LOG.md).

## Delivered scope

1. Private checklist answers, independent of completion.
2. Exact-text lesson notes with autosave, account-scoped IndexedDB recovery, retry/conflict handling and a sign-out draft guard.
3. Independent reflection answers and plain-text evidence using the same recovery lifecycle.
4. Saved reading preferences, outline expansion and authored section resume.
5. Enrolled-edition required progress, review links and Continue.
6. Integrated local study verification, including a focus-mode navigation fix.

The shared interfaces work from imported stable course/lesson/item IDs. They are not restricted to the rate-limiter course or to the lessons used in browser checks. No dependencies, schema migrations, paid services or production settings were added.

## Evidence

Each backend-changing slice ran `npm run verify` against local Supabase. The last complete backend candidate (task 5) passed 25 tooling tests, 266 unit tests, 258 database assertions, native core/upgrade and concurrency checks, and 464 combined backend tests with one explicitly skipped storage-provider integration check. Coverage gates passed: 96.17% statements, 92.65% branches, 99.55% functions and 97.41% lines.

The final task changed only frontend focus handling and documentation. Its regression test failed before the fix and passed afterward; the complete frontend suite passed 109 tests. `npm run typecheck`, `npm run lint` and `npm run build` passed. The main app JavaScript is 162.65 kB gzip; Vite's advisory for the uncompressed chunk remains visible. Coverage thresholds were not reduced.

Browser checks used a disposable local Supabase account and the real API/Data API/database, with a temporary local authentication adapter supplying that synthetic session. This is authenticated application testing, not a claim of real Google/GitHub login verification. The temporary adapter was outside the repository and was not included in builds or commits.

Observed in the integrated check:

- A checklist answer, multiline note, reflection and evidence saved independently and remained exact after reload.
- Completion and review flag remained independent; the course overview changed from 0/30 to 1/30 and listed one review lesson.
- Selecting Build produced a Continue link with `#build`, retained across reload and activated with the keyboard.
- Extra-large proportional text and focus persisted after reload. Previously checked large/sans/dark settings and milestone expansion also persisted.
- Saved focus no longer hides navigation on course overviews. Lesson pages provide an explicit exit control; its state and navigation behavior were checked.
- Signing out removed all private text editors and restored the public sign-in prompts.
- 390px authenticated and 320px guest layouts had no horizontal document overflow; inspected screenshots were readable. No browser console errors were observed.

Automated cases cover account isolation, edition mismatch, stale revisions, uncertain-response retries with the same mutation ID, concurrent edits, quotas, denial paths and malformed drafts. Checks are self-review plus automated/local browser verification, not independent or human review.

## Reproduce a study check

Use a local development account; do not substitute production data for test fixtures.

1. Start the local database, API and frontend using the repository's existing setup instructions.
2. Open the imported course and a lesson while signed in. Save a checklist answer and distinct note/reflection/evidence text; wait for Saved.
3. Change reading preferences and select Save reading settings. Expand a milestone and select Save outline. Follow an authored section link.
4. Mark the lesson complete and Needs review, then return to the course overview. Check the required total, review link and Continue section.
5. Reload and verify the values. Visit another lesson to check field isolation. Sign out and verify private text is absent.
6. In two local sessions for the same test account, exercise stale-revision conflicts. Use the explicit reload/resolve choices; do not automatically overwrite the newer saved value.

## Remaining release boundaries

This batch does not activate deployment automation or alter the live release. Hosted recovery/backup evidence, broader accessibility and download checks, and Google branding verification remain as recorded in the release handoff. Formal screen-reader, browser-zoom, real-device and production OAuth checks were not completed here. Review and coordinate deployment with the owner before publishing these commits.
