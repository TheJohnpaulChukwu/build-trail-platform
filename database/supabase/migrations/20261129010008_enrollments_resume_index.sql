-- Generated from database/migrations/core/20261129010008_enrollments_resume_index.sql; edit the source and run npm run db:prepare.
create index enrollments_resume_index
  on public.enrollments (course_id, pinned_version_id, last_lesson_id, last_section_id, last_section_kind);
