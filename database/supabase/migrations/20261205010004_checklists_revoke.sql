-- Generated from database/migrations/core/20261205010004_checklists_revoke.sql; edit the source and run npm run db:prepare.
revoke all on public.checklist_answers from public, buildtrail_reader, buildtrail_user;
