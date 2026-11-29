-- Generated from database/migrations/providers/supabase/20261201020000_progress_rpc_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.set_lesson_status(jsonb), public.set_review_flag(jsonb)
from anon, authenticated;
