create policy content_read on public.reference_versions
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_version(version_id));
