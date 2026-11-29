-- Generated from database/migrations/core/20261128010029_version_guard_trigger.sql; edit the source and run npm run db:prepare.
create trigger course_version_guard
  before insert or update or delete on public.course_versions
  for each row
  execute function private.guard_course_version();
