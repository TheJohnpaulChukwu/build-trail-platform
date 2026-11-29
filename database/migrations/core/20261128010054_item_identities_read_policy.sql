create policy content_read on public.item_identities
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_item_identity(course_id, lesson_id, item_id));
