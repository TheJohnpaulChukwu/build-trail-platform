-- Generated from database/migrations/providers/supabase/20261202020002_save_note_browser_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.save_note(jsonb) to authenticated;
