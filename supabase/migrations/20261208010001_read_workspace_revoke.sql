-- Generated from database/migrations/core/20261208010001_read_workspace_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.read_workspace(uuid) from public, buildtrail_user, buildtrail_reader;
