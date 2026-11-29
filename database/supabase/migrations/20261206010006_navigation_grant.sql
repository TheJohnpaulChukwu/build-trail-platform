-- Generated from database/migrations/core/20261206010006_navigation_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.touch_resume(jsonb), public.save_navigation(jsonb)
to buildtrail_user;
