alter policy content_read on public.lesson_routes
  using (private.can_read_lesson_route(course_id, lesson_id, slug));
