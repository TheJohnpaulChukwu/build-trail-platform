create constraint trigger course_route_integrity
  after insert or update or delete on public.course_routes deferrable initially deferred
  for each row
  execute function private.check_course_integrity();
