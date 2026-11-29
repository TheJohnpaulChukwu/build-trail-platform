-- Generated from database/migrations/core/20261205010009_set_checklist_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.set_checklist(jsonb) from public, buildtrail_reader, buildtrail_user;
