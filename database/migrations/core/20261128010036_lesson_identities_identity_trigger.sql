create trigger immutable_identity
  before update or delete on public.lesson_identities
  for each row
  execute function private.guard_stable_identity();
