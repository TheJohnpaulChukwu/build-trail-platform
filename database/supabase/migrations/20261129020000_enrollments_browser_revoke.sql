-- Generated from database/migrations/providers/supabase/20261129020000_enrollments_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.enrollments from anon, authenticated;
