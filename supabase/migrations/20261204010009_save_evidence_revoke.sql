-- Generated from database/migrations/core/20261204010009_save_evidence_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.save_evidence(jsonb) from public, buildtrail_reader, buildtrail_user;
