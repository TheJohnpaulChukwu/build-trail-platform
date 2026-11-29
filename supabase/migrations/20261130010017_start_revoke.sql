-- Generated from database/migrations/core/20261130010017_start_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.start_lesson(jsonb) from public, buildtrail_reader, buildtrail_user;
