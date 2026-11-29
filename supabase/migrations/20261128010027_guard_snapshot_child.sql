-- Generated from database/migrations/core/20261128010027_guard_snapshot_child.sql; edit the source and run npm run db:prepare.
-- Lock both old and new parent versions in UUID order, serializing child writes with freezing.
create function private.guard_snapshot_child()
  returns trigger
  language plpgsql
  security definer
  set search_path = ''
  as $$
declare
  target_ids uuid[];
  parent record;
begin
  if tg_op = 'INSERT' then
    target_ids := array[new.version_id];
  elsif tg_op = 'DELETE' then
    target_ids := array[old.version_id];
  else
    target_ids := array[old.version_id, new.version_id];
  end if;
  for parent in
    select id, state
    from public.course_versions
    where id = any (target_ids)
    order by id
    for update
  loop
    if parent.state in ('ready', 'published') then
      raise exception
        using errcode = '23514', message = 'Accepted content snapshot is immutable';
    end if;
  end loop;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end
$$;
