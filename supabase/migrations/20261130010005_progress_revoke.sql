-- Generated from database/migrations/core/20261130010005_progress_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.lesson_progress from public, buildtrail_reader, buildtrail_user;
