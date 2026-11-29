-- Generated from database/migrations/core/20261129010002_enrollment_guard_trigger.sql; edit the source and run npm run db:prepare.
create trigger enrollments_guard
  before insert or update or delete on public.enrollments
  for each row execute function private.guard_enrollment();
