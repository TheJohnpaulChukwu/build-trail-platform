# Database and course-file recovery

Status: standalone PostgreSQL recovery rehearsed with disposable records. Hosted Supabase/Auth recovery, private Storage object download/upload recovery, off-provider retention and scheduling are **not yet verified or configured**. This is operator tooling, not user data export. Never run recovery against the other development chat's database.

## What a recovery point contains

`scripts/backup/create.mjs` captures a full custom-format logical database dump, role definitions/memberships without role passwords, and every immutable file referenced by `public.asset_versions` from an operator-supplied local filesystem mirror, including retained editions and starter files. It does not download from or upload to Supabase Storage. The JSON manifest records format, start/end times, release commit, database name, byte counts and SHA-256 digests. Application UUIDs and provider mappings stay in the database; no re-import regenerates them. The database dump carries schema, functions, policies, grants, owners and migration history where present.

The first release uses private Supabase Storage so course uploads do not require rebuilding the application. Before using this backup tool against hosted data, the operator must obtain a complete local mirror of all object bytes referenced by the quiesced database snapshot, preserving each `storage_path`. A previous importer output directory is insufficient unless it is verified to contain every referenced retained edition and subsequently uploaded object. Hosted mirroring is a remaining prerequisite; no downloader is implemented by these scripts.

The tool verifies source files against the database's existing size/hash metadata. It rejects symlinks and traversal, refuses existing backup directories and writes with owner-only permissions outside this repository. A missing final manifest means an incomplete recovery point. Keep the source tree stable. Checksums detect accidental corruption; they do not authenticate an archive from an untrusted sender. A database dump/roles file can execute code: restore only recovery points from your trusted encrypted destination.

Stop imports, all app writes and Auth changes while exporting. `--quiesced yes` is an operator assertion, not a switch that disables the application. The database dump has its own consistent PostgreSQL snapshot, but the subsequent role/file inventory is not the same transaction; quiescence is required for a consistent set. Resume writes only after successful creation. Do not advertise zero data loss; recovery loses changes after the snapshot.

## Create and retain a recovery point

Requirements: Node matching this repository, PostgreSQL client tools matching the source major version, private local disk, and a privileged operator connection. No new npm dependencies. For a remote source, explicitly set `PGHOST`, `PGPORT`, `PGUSER`, `PGSSLMODE=verify-full`, and a protected `PGPASSFILE`; supply the provider CA through `PGSSLROOTCERT` if needed. Enter passwords using a local secret editor; do not paste them into chat, shell commands/history, screenshots, or URLs. The tools suppress raw subprocess errors. The dump can contain Auth tokens and private learner records even though role passwords are excluded.

Example after reviewing the exact source and stopping its writers (replace paths and commit):

```sh
umask 077
node scripts/backup/create.mjs \
  --database postgres \
  --assets /private/buildtrail/course-assets \
  --output /private/buildtrail-recovery/2026-11-29 \
  --commit FULL_40_CHARACTER_RELEASE_COMMIT \
  --quiesced yes
```

All paths above are examples, not configured storage. A container mode exists only for disposable rehearsal targets named `buildtrail-recovery-*` and uses `CONTAINER_ENGINE=podman` by default (`docker` supported).

Encrypt before copying off the machine. GnuPG's interactive passphrase prompt keeps the passphrase out of process arguments; choose a strong unique passphrase and store it in an owner-controlled password manager separate from the archive:

```sh
tar -C /private/buildtrail-recovery -cf /private/buildtrail-recovery/2026-11-29.tar 2026-11-29
gpg --symmetric --cipher-algo AES256 --output /private/buildtrail-recovery/2026-11-29.tar.gpg /private/buildtrail-recovery/2026-11-29.tar
```

Copy only the encrypted archive to the chosen off-provider destination. Decrypt a downloaded copy, compare it with the original and rehearse recovery before deleting plaintext staging files according to local encrypted-disk policy. Ordinary deletion is not guaranteed secure erasure on SSDs. Keep original course sources independently; the recovery point includes referenced files, not unrelated orphan files or unimported source content.

Proposed owner-operated policy: daily encrypted exports, plus before schema/content changes; retain 7 daily and 4 weekly recovery points. **Owner, destination, scheduler and key recovery are still required decisions.** A laptop that is powered off does not provide dependable daily backups. No schedule, cloud upload, paid feature or billing commitment is created by these scripts. Track last successful off-provider backup age and alert on failure before relying on this policy.

## Isolated restore rehearsal

Run the repeatable local exercise:

```sh
node scripts/restore/rehearse.mjs
```

It creates three uniquely named PostgreSQL containers, no host port mappings, and a temporary directory; applies actual core migrations; seeds synthetic stable users/preferences and course fixtures; exports and restores; tests encryption/decryption, corruption refusal and access controls; removes only its own containers and temporary files. It does not start/stop Supabase or alter shared databases.

For a trusted manually decrypted recovery point, the restore command requires a freshly created disposable standalone container and a new file destination:

```sh
node scripts/restore/restore.mjs \
  --container buildtrail-recovery-UNIQUE_LOWERCASE_NAME \
  --database postgres \
  --standalone-only yes \
  --input /private/rehearsal/recovery-point \
  --assets /private/rehearsal/restored-assets
```

The script verifies all manifest hashes **before any database change**, refuses a nonempty database or cluster containing application roles, restores roles followed by a transactional database restore, then checks file metadata against the restored database and copies files. It preserves the pre-existing bootstrap `postgres` role rather than attempting to create it twice. On a failed restore, discard only that disposable target and retry in a fresh one; do not bypass the checks or reuse a partially restored cluster. It intentionally has no clean/drop/overwrite option. The process buffers dump output, currently capped at 256 MiB: revisit streaming before data approaches that bound.

## Managed Supabase is a separate acceptance gate

Do **not** run the standalone restore script against managed Supabase. Provider roles, ownership, extensions, triggers, Auth schema versions and reserved schemas require a provider-specific procedure. A full `pg_dump` against a managed source may be refused by its permissions; failure is not permission to weaken grants. Review Supabase's [CLI backup/restore procedure](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) for the selected source/destination and installed CLI version. It separates roles, schema and data and handles provider-specific restoration. Database backups do not contain Storage object bytes; Free projects should maintain off-site exports. See [Supabase database backups](https://supabase.com/docs/guides/platform/backups), checked 2026-11-29.

Before launch, approve an isolated Supabase destination, securely enter its database credentials, review generated exports without sharing their contents, restore using the supported procedure, and verify the following:

- Preserve `private.app_users.id`, learner foreign keys, owner assignment and exact `private.auth_identities` provider/issuer/subject mappings. Never match identities by email. A different Supabase project has a different issuer: reconcile mappings through an explicitly reviewed trusted migration without replacing application UUIDs.
- Reconfigure trusted `private.supabase_auth_config`, Auth site/redirect URLs, Google/GitHub providers and secrets for the destination; source provider settings and signing material are not supplied by this filesystem backup. Prove fresh real sign-in resolves to the original application UUID and retained work. Validate stale session behavior; do not assume session tokens survive migration.
- Recheck roles, RLS, RPC grants, private-reader denials and complete API access checks. Upload every restored local-mirror file to the approved private Storage bucket under its exact `storage_path`, preserving required media metadata, before restoring service. Verify the uploaded objects against the recovery manifest and database size/SHA-256 inventory, then test actual authorized download responses and access denials. Hosted download/mirroring and restore-upload procedures must still be implemented and exercised. Never expose an entire backup or private asset directory through a static public path.
- Apply any deletion ledger before allowing access. Automated account deletion/ledger work is deferred; if deletions have occurred, restoration requires explicit non-resurrection handling before launch. Do not restore deleted learner records to public service unchecked.
- Run the saved-work journeys actually merged into the release, including reload persistence, retained course editions and starter hashes. Record elapsed restore time, export age and all missing features.

The first release uses private Supabase Storage rather than deployment-bundled assets. Preserve every database-referenced edition in the verified local mirror and encrypted recovery point. Restoring filesystem bytes locally does not restore hosted Storage objects; the upload and post-upload integrity/access checks are mandatory outstanding steps. Redeploying code alone does not recover the database; restoring the database alone does not recover files, OAuth configuration or operational secrets. After the other development chat merges progress work, rerun this rehearsal and a hosted restore acceptance flow against the exact integrated release.
