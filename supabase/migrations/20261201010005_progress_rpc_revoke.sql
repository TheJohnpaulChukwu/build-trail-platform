-- Generated from database/migrations/core/20261201010005_progress_rpc_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.set_lesson_status(jsonb), public.set_review_flag(jsonb)
from public, buildtrail_reader, buildtrail_user;
