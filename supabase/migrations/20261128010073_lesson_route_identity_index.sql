-- Generated from database/migrations/core/20261128010073_lesson_route_identity_index.sql; edit the source and run npm run db:prepare.
create index lesson_route_identity_idx on public.lesson_routes(course_id, lesson_id);
