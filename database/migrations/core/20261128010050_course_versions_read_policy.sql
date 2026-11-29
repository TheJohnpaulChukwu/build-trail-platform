create policy content_read on public.course_versions
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_version(id));
