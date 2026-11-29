create policy content_read on public.lesson_identities
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_lesson_identity(course_id, lesson_id));
