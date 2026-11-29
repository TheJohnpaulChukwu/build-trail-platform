create trigger snapshot_freeze
  before insert or update or delete on private.course_imports
  for each row
  execute function private.guard_snapshot_child();
