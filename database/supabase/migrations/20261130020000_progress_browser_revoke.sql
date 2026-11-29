-- Generated from database/migrations/providers/supabase/20261130020000_progress_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.lesson_progress from anon, authenticated;
