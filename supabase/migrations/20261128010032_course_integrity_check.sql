-- Generated from database/migrations/core/20261128010032_course_integrity_check.sql; edit the source and run npm run db:prepare.
create function private.check_course_integrity()
  returns trigger
  language plpgsql
  security definer
  set search_path = ''
  as $$
declare
  target uuid;
  c record;
begin
  if tg_table_name = 'courses' then
    target := coalesce(new.id, old.id);
  else
    target := coalesce(new.course_id, old.course_id);
  end if;
  select *
  into
    c
  from public.courses
  where id = target;
  if not found then
    return null;
  end if;
  if c.active_version_id is not null and not exists (
    select 1
    from public.course_versions
    where id = c.active_version_id
      and course_id = c.id
      and state = 'published'
  ) then
    raise exception
      using errcode = '23514', message = 'Active version must be published';
  end if;
  if (
    select count(*)
    from public.course_routes
    where course_id = c.id
      and is_canonical
      and slug = c.slug
  ) <> 1 then
    raise exception
      using errcode = '23514', message = 'Canonical course route must match course slug';
  end if;
  return null;
end
$$;
