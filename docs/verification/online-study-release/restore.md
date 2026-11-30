# Recovery verification — first online study preparation

Executed 2026-11-29 America/Edmonton against the release worktree based on `500c2d956a8632df257e0782b7c02997b3f39e00`. These are local disposable results, not hosted Supabase recovery acceptance. The selected release storage is private Supabase Storage to support uploads without rebuilding; the scripts only snapshot and restore a verified local filesystem mirror.

## Executed checks

`node scripts/restore/rehearse.mjs` — **PASS**, final run 15.9 seconds including three fresh PostgreSQL containers and cleanup. Container image is pinned to the PostgreSQL 18 digest already used by the repository's core-portability suite. No host ports were mapped. All containers used unique `buildtrail-recovery-<UUID>` names; only those containers and the test's temporary directory were removed. No shared Supabase service or other chat checkout was changed.

The exercise applies the actual core migration set and synthetic content fixture, adds a stable application UUID and preference revision, and copies database-referenced synthetic file bytes. It then checks:

- Full database dump plus role definitions (without role passwords) and immutable files can be backed up and restored into a separate empty cluster.
- A GnuPG AES256 encrypted tar archive decrypts byte-for-byte to the original. The disposable random passphrase stays in a temporary mode-0600 file and is removed; no real secrets are used.
- Application UUID, preference value/revision, complete course-version records and asset metadata match the source after restore.
- Table owners, effective ACLs, RLS flags, full policy definitions and role capability flags match the source. PostgreSQL normalizes explicit owner-only ACLs to default ACLs on restore; comparison accounts for that equivalent representation.
- Restricted reader can see only the listed published course and still cannot mutate it.
- Every restored referenced file matches the original bytes.
- Tampered asset and database-dump bytes are refused before creating application tables or roles in the destination.
- Reusing a nonempty restore target is refused; a symlinked source asset is refused.

`node_modules/.bin/eslint scripts/backup scripts/restore` — **PASS** after fixing the initial control-regex, unused import and explicit Buffer import findings.

`node_modules/.bin/prettier --write scripts/backup scripts/restore docs/runbooks/backup-restore.md` — applied; final formatting check recorded by the coordinating release check.

The first execution caught an unsupported `pg_dumpall --exclude-role` option; the implementation now exports roles without passwords and skips only the exact bootstrap `CREATE ROLE postgres;` statement during disposable restoration. The next execution caught the effective-ACL comparison issue above. These were corrected and the complete exercise rerun successfully. This was implementation followed by real integration checks and self-review, not a test-first development claim or independent human review.

## Blocked / not run

- Managed Supabase source export, provider-specific role/schema/data restore, Auth migration and real Google/GitHub sign-in after restore: **not run**. Require approved isolated destination, privileged credentials entered privately, and provider setup. Standalone PostgreSQL cannot establish those results.
- Private Supabase Storage inventory/download into a complete mirror and restore upload to a private bucket: **not implemented or tested by this recovery tooling**. Obtain all object bytes for the quiesced database snapshot, verify database/manifest hashes, restore their exact object paths and metadata, and verify uploaded bytes plus authorized download/denial behavior. The local synthetic-file rehearsal does not establish Storage recovery.
- Off-provider upload/download, dependable daily scheduler, retention enforcement, production key recovery and backup-age alerts: **not configured or tested**. Owner must select destination, scheduling mechanism and custodian. Encryption round-trip alone does not establish off-provider retention.
- Actual reader/API downloads and saved-work acceptance against the restored database: **not run in this rehearsal**. The synthetic file fixture validates recovery hashes, not media decoding or the deployed authorized download path. The release integration suite must cover actual imported bytes and currently merged journeys.
- Automated account deletion and deletion-ledger replay: feature deferred; no completion claimed. Any real deletion must be reconciled before bringing restored records online.
- Recovery at the hosted PostgreSQL version and production-sized data: **not run**. Script buffering is bounded at 256 MiB; revisit streaming as data grows.

After integrating lesson/progress PR #28 (`b7d0056`), the coordinating agent reran `node scripts/restore/rehearse.mjs`: **PASS**, 17.0 seconds. It again used only disposable standalone containers, not the existing development database.

The measured local exercise is within a working day, but it does not establish a hosted end-to-end recovery time objective. No launch-ready/full recovery claim is made. Follow [the runbook](../../runbooks/backup-restore.md) and complete managed recovery acceptance before admitting learner data.
