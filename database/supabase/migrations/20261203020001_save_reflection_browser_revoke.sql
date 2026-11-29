-- Generated from database/migrations/providers/supabase/20261203020001_save_reflection_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.save_reflection(jsonb) from anon, authenticated;
