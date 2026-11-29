create policy content_read on public.course_routes
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_course(course_id));
