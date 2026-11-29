-- Generated from database/migrations/core/20261128010036_lesson_identities_identity_trigger.sql; edit the source and run npm run db:prepare.
create trigger immutable_identity
  before update or delete on public.lesson_identities
  for each row
  execute function private.guard_stable_identity();
