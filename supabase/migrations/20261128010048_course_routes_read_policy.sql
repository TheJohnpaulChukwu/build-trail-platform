-- Generated from database/migrations/core/20261128010048_course_routes_read_policy.sql; edit the source and run npm run db:prepare.
create policy content_read on public.course_routes
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_course(course_id));
