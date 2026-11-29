-- Generated from database/migrations/core/20261128010072_item_stable_index.sql; edit the source and run npm run db:prepare.
create index item_stable_idx on public.item_versions(course_id, lesson_id, item_id);
