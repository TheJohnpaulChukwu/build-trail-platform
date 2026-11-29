-- Generated from database/migrations/core/20261203010001_reflections_lesson_index.sql; edit the source and run npm run db:prepare.
create index reflection_answers_item_idx on public.reflection_answers(course_id, lesson_id, item_id, kind);
