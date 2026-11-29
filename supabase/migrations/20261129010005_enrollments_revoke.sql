-- Generated from database/migrations/core/20261129010005_enrollments_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.enrollments from public, buildtrail_reader, buildtrail_user;
