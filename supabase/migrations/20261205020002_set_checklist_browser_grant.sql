-- Generated from database/migrations/providers/supabase/20261205020002_set_checklist_browser_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.set_checklist(jsonb) to authenticated;
