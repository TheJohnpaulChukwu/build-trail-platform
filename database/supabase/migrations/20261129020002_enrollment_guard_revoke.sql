-- Generated from database/migrations/providers/supabase/20261129020002_enrollment_guard_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.guard_enrollment() from anon, authenticated, service_role;
