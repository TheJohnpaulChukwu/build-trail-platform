-- Generated from database/migrations/providers/supabase/20261204020001_save_evidence_browser_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.save_evidence(jsonb) from anon, authenticated;
