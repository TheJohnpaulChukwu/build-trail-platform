-- Generated from database/migrations/providers/supabase/20261205020000_checklists_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.checklist_answers from anon, authenticated;
