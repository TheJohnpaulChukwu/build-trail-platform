create policy content_read on public.search_documents
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_version(version_id));
