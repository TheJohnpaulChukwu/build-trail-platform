-- Generated from database/migrations/core/20261203010009_save_reflection_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.save_reflection(jsonb) from public, buildtrail_reader, buildtrail_user;
