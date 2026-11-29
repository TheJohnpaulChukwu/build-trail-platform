-- Generated from database/migrations/core/20261128010071_lesson_stable_index.sql; edit the source and run npm run db:prepare.
create index lesson_stable_idx on public.lesson_versions(course_id, lesson_id);
