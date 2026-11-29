-- Generated from database/migrations/core/20261128010081_lesson_route_policy.sql; edit the source and run npm run db:prepare.
alter policy content_read on public.lesson_routes
  using (private.can_read_lesson_route(course_id, lesson_id, slug));
