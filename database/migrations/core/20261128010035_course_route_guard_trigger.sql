create trigger immutable_course_route
  before update or delete on public.course_routes
  for each row
  execute function private.guard_course_route();
