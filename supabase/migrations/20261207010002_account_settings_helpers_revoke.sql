-- Generated from database/migrations/core/20261207010002_account_settings_helpers_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.valid_account_settings_command(text, jsonb), private.edit_account_settings(text, jsonb)
from public, buildtrail_reader, buildtrail_user;
