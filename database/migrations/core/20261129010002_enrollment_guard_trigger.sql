create trigger enrollments_guard
  before insert or update or delete on public.enrollments
  for each row execute function private.guard_enrollment();
