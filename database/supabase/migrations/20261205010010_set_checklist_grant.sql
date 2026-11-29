-- Generated from database/migrations/core/20261205010010_set_checklist_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.set_checklist(jsonb) to buildtrail_user;
