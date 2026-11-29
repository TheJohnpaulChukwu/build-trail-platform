-- Generated from database/migrations/core/20261128010077_lesson_milestone_index.sql; edit the source and run npm run db:prepare.
create index lesson_milestone_idx on public.lesson_versions(course_id, version_id, milestone_id);
