# BuildTrail release handoff for the development chat

The online release work is merged in PR #29: https://github.com/TheJohnpaulChukwu/build-trail-platform/pull/29 (main merge bf762c70630db76a488f171f0a8e993568113ee6). Fetch current main and integrate it into your own working branch before further development; preserve any uncommitted work. Do not reset shared databases or restart another chat's services without coordinating.

## What is live

- Website/API: https://buildtrail-jworks.vercel.app, one Vercel Hobby project under JayWorks. No staging instance or paid service was added.
- Database/Auth/files: existing Supabase Free project smkwzdegawcqaenxytcq in us-west-2. Applied 273 canonical migrations, configured the trusted Auth issuer and private course-assets bucket.
- Production source release: e72210271e260d73a1ca8928773410f147d937b6. Later merged changes are documentation/evidence, not new deployed behavior. Check `/api/v1/health` before assuming main and production match.
- Course rate-limiter-python v1.2.0: 30 lessons, hosted version f8968c77-decc-41c9-8f24-0a6fc5dbcbc9. Published using the trusted importer without rebuilding the application. All 11 starter ZIP files matched the importer mirror by SHA-256.
- Real Google and GitHub sign-in tested successfully, returning to the pinned lesson; signed-in sessions survived reload. Completion/review changes persisted in the GitHub journey, then the lesson was reopened and the test review flag cleared.
- Approved privacy notice: https://buildtrail-jworks.vercel.app/privacy, linked from footer and sign-in. Homepage/privacy URL and exact domain are saved in Google branding; Google brand verification is unfinished.

## Changes your development must preserve

- `npm run build:hosting -- <manifest>` packages frontend and API together as Vercel Build Output. Runtime uses Node 24; API routes precede static/SPA fallback. Security and cache headers are configured.
- Private Storage adapters preserve existing access, retained-edition, size and integrity checks. Only trusted importer tooling gets an administrative Storage credential; browser and ordinary API runtime use the public project key plus verified caller identity.
- Imports verify immutable uploaded bytes before publishing. Keep expected-current-version guards. Never discard older assets or change a learner's pinned edition as a side effect of publishing a course.
- Application callback: https://buildtrail-jworks.vercel.app/auth/callback. Google/GitHub provider callback: https://smkwzdegawcqaenxytcq.supabase.co/auth/v1/callback. No wildcard preview callbacks.
- Preserve portable application UUIDs and exact trusted provider mappings. Do not use email matching to implement account recovery or manually relink accounts.
- Applied migrations are immutable; use new forward migrations and preserve the repository's single-top-level-statement convention. Keep production changes backward-compatible with the currently deployed app.
- Secrets are outside Git. Do not print local credential files, copy secrets into browser builds or request them in chat. The owner confirmed the earlier database credential issue is handled; do not reopen that action without new evidence.

## Verification completed and limits

Full local verification passed for the backend/storage release after integrating lesson/progress b7d0056: 25 tooling tests, 259 unit tests, 77 frontend tests, 258 database assertions, core fresh/upgrade and concurrency checks, and 451 combined backend tests. Coverage gates passed. One real local Storage integration test was skipped because that service is disabled; this was not counted as a pass. Later privacy-only code passed 77 frontend tests, typecheck, targeted lint, build and browser checks.

A disposable standalone database/file backup-and-restore rehearsal passed, including encryption round trip, identity/access preservation, hash verification and refusal of corrupt or unsafe targets. It did not restore managed Supabase/Auth/Storage.

Browser checks covered public reading/downloads, both real providers, progress reloads, skip-link focus, mobile reflow and sampled security headers. These are bounded checks, not a full WCAG or cross-device certification. Review was self-review.

Still unfinished:

- Hosted database/Auth/Storage recovery, complete Storage mirroring/re-upload and dependable encrypted off-provider backup retention/scheduling.
- Hosted starter ZIP streaming above 4.5 MB, broader access-denial/provider cancellation/expiry/two-account checks, and broader accessibility/assistive-technology testing.
- Google brand verification.
- Existing roadmap features: notes/checklist/reflection/evidence editors, persisted preferences and resume UI. Do not claim these exist from the database foundation alone.

## CI/CD and next integration steps

CI exists in `.github/workflows/platform.yml`: PR/main verification plus documentation tests. Automatic production deployment does not exist yet. Production uploads remain manual; merging main does not deploy it. Do not enable a second Vercel Git deployment path independently.

Read [the CI/CD implementation plan](../runbooks/ci-cd-plan.md). It proposes GitHub Actions controlling the exact tested commit: build, recovery prerequisite, compatible migrations, Vercel deployment, live smoke checks. Course publication is a separate guarded content release that does not require rebuilding the app. Shared production serialization, private credentials, safe retries, failure handling and acceptance criteria are specified. Implementation/activation remains future work, not an enabled service.

After integrating these changes, run the repository checks appropriate to your changes. Before the next production release, verify the integrated build and smoke-test public reading, starter integrity, both OAuth providers and saved progress. Compare the health SHA to the intended artifact. Do not reset production, seed it with test data or treat app rollback as database rollback. Coordinate deployment and migration work with the owner.

Read these records first:

- [Release runbook](../runbooks/online-study-release.md)
- [CI/CD plan](../runbooks/ci-cd-plan.md)
- [Recovery procedure](../runbooks/backup-restore.md)
- [Verification evidence](../verification/online-study-release/checks.md)
- [Recovery evidence](../verification/online-study-release/restore.md)
- [Build log](../../BUILD_LOG.md)

This is a handoff note for the owner to send; no message was automatically sent to another chat.
