-- Generated from database/migrations/core/20261128010031_course_route_guard.sql; edit the source and run npm run db:prepare.
create function private.guard_course_route()
  returns trigger
  language plpgsql
  set search_path = ''
  as $$
begin
  if tg_op = 'DELETE' then
    raise exception
      using errcode = '23514', message = 'Historical route must be retained';
  end if;
  if new.slug <> old.slug or new.course_id <> old.course_id then
    raise exception
      using errcode = '23514', message = 'Historical route cannot be reassigned';
  end if;
  return new;
end
$$;
