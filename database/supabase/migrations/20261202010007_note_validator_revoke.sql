-- Generated from database/migrations/core/20261202010007_note_validator_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.valid_save_note_command(jsonb) from public, buildtrail_reader, buildtrail_user;
