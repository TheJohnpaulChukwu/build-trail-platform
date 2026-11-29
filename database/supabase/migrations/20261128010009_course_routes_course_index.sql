-- Generated from database/migrations/core/20261128010009_course_routes_course_index.sql; edit the source and run npm run db:prepare.
create index course_routes_course_idx on public.course_routes(course_id);
