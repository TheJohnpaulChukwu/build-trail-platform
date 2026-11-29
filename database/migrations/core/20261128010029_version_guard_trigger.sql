create trigger course_version_guard
  before insert or update or delete on public.course_versions
  for each row
  execute function private.guard_course_version();
