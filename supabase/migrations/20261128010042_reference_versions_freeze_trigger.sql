-- Generated from database/migrations/core/20261128010042_reference_versions_freeze_trigger.sql; edit the source and run npm run db:prepare.
create trigger snapshot_freeze
  before insert or update or delete on public.reference_versions
  for each row
  execute function private.guard_snapshot_child();
