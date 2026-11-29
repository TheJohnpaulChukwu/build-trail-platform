-- Generated from database/migrations/core/20261128010008_canonical_course_route_index.sql; edit the source and run npm run db:prepare.
create unique index course_routes_one_canonical on public.course_routes(course_id) where is_canonical;
