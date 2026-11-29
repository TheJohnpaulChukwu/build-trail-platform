-- Generated from database/migrations/core/20261206010005_navigation_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.touch_resume(jsonb), public.save_navigation(jsonb)
from public, buildtrail_reader, buildtrail_user;
