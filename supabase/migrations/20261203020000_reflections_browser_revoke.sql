-- Generated from database/migrations/providers/supabase/20261203020000_reflections_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.reflection_answers from anon, authenticated;
