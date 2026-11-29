-- Generated from database/migrations/providers/supabase/20261206020001_navigation_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.touch_resume(jsonb), public.save_navigation(jsonb)
to authenticated;
