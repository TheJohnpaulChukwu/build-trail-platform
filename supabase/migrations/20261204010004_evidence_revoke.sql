-- Generated from database/migrations/core/20261204010004_evidence_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.lesson_evidence from public, buildtrail_reader, buildtrail_user;
