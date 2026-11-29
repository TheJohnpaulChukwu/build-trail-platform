-- Generated from database/migrations/core/20261205010007_checklist_validator_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.valid_set_checklist_command(jsonb) from public, buildtrail_reader, buildtrail_user;
