-- Generated from database/migrations/core/20261130010001_progress_lesson_index.sql; edit the source and run npm run db:prepare.
create index lesson_progress_lesson_idx on public.lesson_progress(course_id, lesson_id);
