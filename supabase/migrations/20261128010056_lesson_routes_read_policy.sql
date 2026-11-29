-- Generated from database/migrations/core/20261128010056_lesson_routes_read_policy.sql; edit the source and run npm run db:prepare.
create policy content_read on public.lesson_routes
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_lesson_identity(course_id, lesson_id));
