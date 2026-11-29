-- Generated from database/migrations/core/20261209010000_course_imports.sql; edit the source and run npm run db:prepare.
-- Retain authoring metadata not projected into existing reader tables (visuals,
-- demos, prerequisites and provenance) and trusted identity history for reimports.
create table private.course_imports (
  version_id uuid primary key references public.course_versions(id) on delete restrict,
  manifest jsonb not null check (private.bounded_json(manifest, 524288, 12, 50000))
);
