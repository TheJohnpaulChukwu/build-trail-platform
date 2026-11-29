-- Generated from database/migrations/core/20261206010002_navigation_helpers_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.valid_navigation_command(text, jsonb), private.edit_navigation(text, jsonb)
from public, buildtrail_reader, buildtrail_user;
