-- Generated from database/migrations/core/20261202010009_save_note_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.save_note(jsonb) from public, buildtrail_reader, buildtrail_user;
