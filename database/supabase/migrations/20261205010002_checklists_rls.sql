-- Generated from database/migrations/core/20261205010002_checklists_rls.sql; edit the source and run npm run db:prepare.
alter table public.checklist_answers enable row level security;
