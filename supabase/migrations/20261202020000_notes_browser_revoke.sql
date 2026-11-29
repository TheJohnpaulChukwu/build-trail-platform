-- Generated from database/migrations/providers/supabase/20261202020000_notes_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.lesson_notes from anon, authenticated;
