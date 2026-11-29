-- Generated from database/migrations/core/20261203010007_reflection_validator_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.valid_save_reflection_command(jsonb) from public, buildtrail_reader, buildtrail_user;
