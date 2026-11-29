-- Generated from database/migrations/core/20261201010006_progress_rpc_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.set_lesson_status(jsonb), public.set_review_flag(jsonb)
to buildtrail_user;
