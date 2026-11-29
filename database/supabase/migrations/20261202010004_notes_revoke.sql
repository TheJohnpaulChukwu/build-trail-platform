-- Generated from database/migrations/core/20261202010004_notes_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.lesson_notes from public, buildtrail_reader, buildtrail_user;
