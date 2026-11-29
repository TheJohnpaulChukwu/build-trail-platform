-- Generated from database/migrations/core/20261128010039_milestone_versions_freeze_trigger.sql; edit the source and run npm run db:prepare.
create trigger snapshot_freeze
  before insert or update or delete on public.milestone_versions
  for each row
  execute function private.guard_snapshot_child();
