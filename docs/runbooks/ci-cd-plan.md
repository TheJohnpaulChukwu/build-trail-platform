# CI/CD implementation plan

Status: planned, not implemented or enabled. Requested by the owner on November 29, 2026. This document records the proposed follow-up to release PR #29; it does not authorize changing production credentials, protections or deployment triggers.

## Current state and intended outcome

BuildTrail is live at https://buildtrail-jworks.vercel.app. Production was deployed manually using the prebuilt Vercel artifact. `.github/workflows/platform.yml` runs platform verification and documentation tests on pull requests and pushes to main; it has no deployment job. A workflow definition is not evidence that a particular run passed.

The target is a passing merge to main releasing the exact tested commit through GitHub Actions, with database migrations ordered before frontend/API deployment. Keep one Vercel Hobby project and the existing Supabase Free project. No permanent staging environment, paid branching, billing commitments or second automatic deployment path. Keep Vercel's direct Git deployment disabled so it cannot bypass the ordered release.

| Change                                     | Release behavior                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Frontend/API                               | Build together with `npm run build:hosting`; deploy the tested artifact to the existing Vercel project. |
| Database schema, functions, grants and RLS | Apply only new reviewed migrations using the repository's Supabase wrapper before app deployment.       |
| Learner accounts and saved work            | Preserve production records. Never reset, replace with development data or run development seeds.       |
| Course lessons and starter assets          | Publish explicit course releases through the existing trusted importer, independently of app rebuilds.  |
| Storage buckets and policies               | Apply versioned, reviewed configuration changes; never synchronize by deleting production objects.      |
| OAuth credentials and provider settings    | Maintain separately in provider settings. Routine app releases do not overwrite them.                   |

## Delivery sequence

Implement as a focused follow-up PR after #29 merges. Start a separate branch/worktree from the then-current main. Reuse existing scripts rather than introducing another deployment framework.

1. **Establish prerequisites.** Verify current repository plan, Actions allowances and available branch/environment protections without upgrading. Require platform and documentation checks on main where the plan supports it. Finish hosted database/Auth/file recovery acceptance and choose the backup custodian, encrypted destination, retention and key recovery before enabling automatic database mutations. See [recovery runbook](backup-restore.md).
2. **Extend CI.** Keep `npm ci`, existing verification, generated migration/type drift checks and documentation tests. Add production package validation with non-secret test configuration, course validation and explicit release-manifest validation. Build/test on disposable runner dependencies; PR jobs receive no production secrets. Pin external actions and CLI versions. Do not use privileged `pull_request_target` execution of untrusted PR code.
3. **Add ordered production release.** Trigger on main updates, with deploy jobs depending on successful verification of the same immutable commit. Generate the hosting manifest with that commit SHA. Build before touching production. Check target identifiers and migration history; require the configured recovery prerequisite; apply pending compatible migrations; deploy the same artifact; run live smoke checks. Stop at any failed step. Do not check out a moving main reference midway through a release.
4. **Add course publication.** Define an explicit versioned release manifest identifying the course source, expected active edition and intended new edition/source hash. Validate all changes in CI; a content-only release skips the app deployment. Permit a manual publication workflow for a reviewed immutable source on main. It must reuse importer validation, immutable object writes, byte/hash checks and conditional publication. Manual uploads outside Git continue through trusted importer tooling; arbitrary paths or unreviewed refs must not become privileged workflow input.
5. **Handle retries and concurrent work.** App and content jobs share a production concurrency group, with in-flight mutation jobs never cancelled by a newer push. Recheck whether a queued release is superseded before mutation. A later commit must include still-needed migrations/content declarations; detect changed releases against the last successfully released state, not merely the immediately preceding commit. Maintain an explicit release record. Reconcile retries against applied migrations, deployment SHA and course source hash; a changed active edition requires review, not blindly replacing the expected-current guard.
6. **Add smoke checks and recovery actions.** Verify canonical URL, health release SHA, public catalogue/lesson, starter hashes, anonymous access denial and required headers. Document manual real-provider checks without storing owner browser sessions in CI. Record the previous Vercel deployment, database migration IDs and content editions for recovery. Produce a concise job summary and retain only non-secret operational artifacts.
7. **Validate, then enable.** Land the workflow initially disabled for production mutation. Review exact destinations, privileges, backup gate and initial-run procedure with the owner before activation. Test the pipeline gates and conduct one approved harmless production release, then one content-only release. Do not claim automatic deployment works until a merge-triggered run completes and the canonical site reports that commit.

## Database and storage safety

Use additive, backward-compatible migrations so the old application continues working while migrations run. Introduce new columns/functions before the app depends on them; remove obsolete structures in a later separately reviewed release. Previously applied migration files are immutable. Data backfills need bounded, restartable operations with validation; they are not ordinary development seeds.

Convert any ongoing bucket/policy changes into the repository's versioned migration mechanism or an explicitly versioned deployment step. Review the existing one-time bootstrap scripts before reuse; never blindly rerun issuer/bootstrap configuration on each merge. Preserve private buckets, exact access policies and retained edition objects. Releasing new code or course content must not delete learner records or older pinned course editions.

A successful migration followed by a failed deployment leaves the old app running against the expanded schema. A partially applied migration batch must stop and report the applied prefix; do not assume the whole batch is one transaction or automatically reverse it. Resolve with a reviewed forward fix.

## Credentials and exact destinations

| Setting            | Destination / handling                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Production website | `https://buildtrail-jworks.vercel.app`                                                                                                                |
| Vercel project     | `buildtrail-jworks`, project `prj_ieQBe8xSuJTAvK8Vl4VoaK3MyHgM`, team `team_94dZpkGdiBAAK6lbqNqZs9NF`                                                 |
| Supabase project   | `smkwzdegawcqaenxytcq`, existing us-west-2 project                                                                                                    |
| Files              | Private `course-assets` bucket                                                                                                                        |
| Ordinary variables | Project/team identifiers, public Supabase URL/key, approved region and origin                                                                         |
| Protected secrets  | Vercel deployment token, privileged database credential, trusted Storage importer key; optional backup encryption/destination credentials once chosen |

The owner enters secrets privately in GitHub settings. Scope credentials as narrowly as the providers support. Limit each secret to the job that requires it; production secrets never enter Vite inputs, browser bundles, PR jobs, source control, job summaries or uploaded artifacts. Public project keys are not administrative keys. Use a temporary protected pgpass file and certificate-validated TLS rather than passwords in command-line URLs. Clean temporary credential files even on failure. GitHub secret masking is an additional safeguard, not permission to print sensitive values.

Prefer GitHub's production environment protections if available on the current plan; otherwise document the available protection and obtain owner review before activation. Do not assume paid approval rules exist. Keep minimum workflow permissions, short artifact retention and paid Actions usage disabled; check actual plan limits before enabling schedules. No provider tokens need to be pasted into chat.

## Failure behavior

| Failure                                | Required result                                                                                          |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Tests, course validation or build fail | No production mutation or deployment.                                                                    |
| Backup prerequisite fails or is stale  | No automatic database mutation; report the recovery blocker.                                             |
| Migration fails                        | Stop before app deployment; report applied migration IDs without dumping data/secrets.                   |
| File upload/hash verification fails    | Existing published edition remains active; retain immutable uploaded objects for reviewed cleanup later. |
| Course expected-current guard fails    | Stop and reconcile the active edition; never force publication.                                          |
| Deploy fails                           | Report failure; preserve the previous working deployment.                                                |
| Post-deploy smoke check fails          | Mark release failed and identify the previous compatible deployment for operator rollback.               |

Vercel rollback changes application code only. It does not restore database records, remove migrations or undo content publication. Use reviewed forward migrations for schema repairs and an explicitly checked publication operation for content rollback. Destructive restoration is a separate incident procedure, never an automatic deployment failure response.

## Acceptance checklist

- [ ] CI tests the exact candidate with no production secrets on PRs, including fork PRs.
- [ ] Failed checks/build prevent production jobs; target identifiers are validated.
- [ ] Backward-compatible migration succeeds while the previous app remains usable.
- [ ] Migration failure stops deployment; retry recognizes already applied migrations.
- [ ] A merge-triggered harmless release updates the canonical health SHA to the tested commit.
- [ ] Concurrent queued releases cannot deploy an older version over a newer one or cancel an in-flight mutation.
- [ ] Content-only publication works without app rebuild; retry, hash failure and active-edition conflict behave safely.
- [ ] Existing accounts, progress, retained edition pins and starter hashes survive the release.
- [ ] Live smoke failure is visible; previous app deployment can be restored without reverting data.
- [ ] Credential handling and artifact contents are inspected without exposing secrets.
- [ ] Hosted recovery acceptance and backup operational ownership are recorded separately.
- [ ] No paid service, paid usage or permanent second environment was enabled.

## References and handoff

[Vercel GitHub Actions deployment](https://vercel.com/kb/guide/how-can-i-use-github-actions-with-vercel) supports prebuilt artifact deployment; [Supabase database migration deployment](https://supabase.com/docs/guides/deployment/database-migrations) supports CI-driven migrations. Consult current CLI documentation when implementing; the installed Supabase wrapper uses `--remote`, not older examples' flags. Sources checked November 29, 2026.

The [release runbook](online-study-release.md) and [verification record](../verification/online-study-release/checks.md) describe what is actually deployed and tested. This plan does not close existing hosted recovery, accessibility, large-download or Google-brand-verification gaps. Implementation must update the build log with observed evidence and leave unresolved checks explicit.
