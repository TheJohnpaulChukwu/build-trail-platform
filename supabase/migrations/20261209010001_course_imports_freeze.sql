-- Generated from database/migrations/core/20261209010001_course_imports_freeze.sql; edit the source and run npm run db:prepare.
create trigger snapshot_freeze
  before insert or update or delete on private.course_imports
  for each row
  execute function private.guard_snapshot_child();
