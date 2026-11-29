-- Generated from database/migrations/providers/supabase/20261205020001_set_checklist_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.set_checklist(jsonb) from anon, authenticated;
