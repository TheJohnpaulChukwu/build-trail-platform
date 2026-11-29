# Keep each learner on their enrolled course edition

## What this gives BuildTrail

BuildTrail can store which published course edition each learner is studying. Publishing a newer edition does not replace an existing learner's saved edition. Each active learner can read only their own enrollment; the platform owner cannot inspect other learners' enrollment rows.

This is database groundwork. There is no new screen or learner-facing enrollment/save endpoint. The next API section must create enrollments with quota accounting, retry protection and the correct active-edition selection in one transaction.

## Changes

- Add enrollment storage referencing BuildTrail application users and same-course published versions.
- Keep the enrolled edition fixed and protect workspace/navigation counters from moving backwards.
- Validate resume lesson/section and expanded milestones against that edition.
- Retain enrollment state when content is withdrawn or a provider login is removed; delete it with an explicit application-account deletion.
- Deny anonymous reads and all direct browser writes; keep owner privileges separate from private learner data.
- Add PostgreSQL constraint/upgrade tests, Supabase authorization tests and real Data API scenarios.
- Configure a coordinated coder/tester/reviewer workflow and maintain a live roadmap.

## Verification

Local `npm run verify` passed: 105 unit tests, 25 real integration tests, 160 database assertions, eight tooling tests and existing concurrency regressions. Fresh/upgrade migration checks and reproducible types passed. Independent agent review reported no actionable findings.

See the [section verification record](../verification/backend-03/README.md) for final executed results and limits. No remote CI run or deployment is claimed by this prepared description.
