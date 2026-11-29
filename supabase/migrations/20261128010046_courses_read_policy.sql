-- Generated from database/migrations/core/20261128010046_courses_read_policy.sql; edit the source and run npm run db:prepare.
create policy content_read on public.courses
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_course(id));
