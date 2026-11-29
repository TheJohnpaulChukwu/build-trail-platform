-- Generated from database/migrations/core/20261202010001_notes_lesson_index.sql; edit the source and run npm run db:prepare.
create index lesson_notes_lesson_idx on public.lesson_notes(course_id, lesson_id);
