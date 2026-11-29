create trigger snapshot_freeze
  before insert or update or delete on public.milestone_versions
  for each row
  execute function private.guard_snapshot_child();
