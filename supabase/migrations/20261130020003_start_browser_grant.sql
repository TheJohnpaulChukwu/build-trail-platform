-- Generated from database/migrations/providers/supabase/20261130020003_start_browser_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.start_lesson(jsonb) to authenticated;
