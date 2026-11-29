-- Generated from database/migrations/core/20261130010002_progress_completion_index.sql; edit the source and run npm run db:prepare.
create index lesson_progress_completion_idx on public.lesson_progress(course_id, completed_version_id, lesson_id);
