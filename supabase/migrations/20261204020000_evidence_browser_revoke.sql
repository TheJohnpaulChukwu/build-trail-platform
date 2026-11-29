-- Generated from database/migrations/providers/supabase/20261204020000_evidence_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.lesson_evidence from anon, authenticated;
