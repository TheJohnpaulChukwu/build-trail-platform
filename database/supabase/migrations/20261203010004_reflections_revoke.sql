-- Generated from database/migrations/core/20261203010004_reflections_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.reflection_answers from public, buildtrail_reader, buildtrail_user;
