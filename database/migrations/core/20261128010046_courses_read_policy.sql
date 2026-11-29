create policy content_read on public.courses
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_course(id));
