-- Generated from database/migrations/core/20261204010001_evidence_lesson_index.sql; edit the source and run npm run db:prepare.
create index lesson_evidence_lesson_idx on public.lesson_evidence(course_id, lesson_id);
