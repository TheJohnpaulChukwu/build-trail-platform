-- Generated from database/migrations/providers/supabase/20261201020001_progress_rpc_browser_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.set_lesson_status(jsonb), public.set_review_flag(jsonb)
to authenticated;
