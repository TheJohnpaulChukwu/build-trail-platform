-- Generated from database/migrations/providers/supabase/20261202020001_save_note_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.save_note(jsonb) from anon, authenticated;
