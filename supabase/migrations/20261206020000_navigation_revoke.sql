-- Generated from database/migrations/providers/supabase/20261206020000_navigation_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.touch_resume(jsonb), public.save_navigation(jsonb)
from anon, authenticated;
