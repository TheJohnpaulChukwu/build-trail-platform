-- Generated from database/migrations/core/20261129010007_enrollment_guard_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.guard_enrollment() from public, buildtrail_reader, buildtrail_user;
