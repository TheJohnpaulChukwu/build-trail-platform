create trigger immutable_identity
  before update or delete on public.item_identities
  for each row
  execute function private.guard_stable_identity();
