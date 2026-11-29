-- Generated from database/migrations/core/20261128010030_stable_identity_guard.sql; edit the source and run npm run db:prepare.
create function private.guard_stable_identity()
  returns trigger
  language plpgsql
  set search_path = ''
  as $$
begin
  if tg_op = 'DELETE' or new is distinct from old then
    raise exception
      using errcode = '23514', message = 'Stable identity cannot be removed or reassigned';
  end if;
  return new;
end
$$;
