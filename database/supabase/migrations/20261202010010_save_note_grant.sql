-- Generated from database/migrations/core/20261202010010_save_note_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.save_note(jsonb) to buildtrail_user;
