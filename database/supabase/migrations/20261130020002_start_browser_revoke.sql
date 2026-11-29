-- Generated from database/migrations/providers/supabase/20261130020002_start_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.start_lesson(jsonb) from anon, authenticated;
