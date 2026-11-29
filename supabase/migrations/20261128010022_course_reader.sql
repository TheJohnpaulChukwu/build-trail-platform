-- Generated from database/migrations/core/20261128010022_course_reader.sql; edit the source and run npm run db:prepare.
create function private.can_read_course(target uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $$
  select
    exists (
      select 1
      from public.courses c
      where c.id = target
        and (private.is_platform_owner()
          or (c.visibility = 'listed'
            and exists (
              select 1
              from public.course_versions v
              where v.id = c.active_version_id
                and v.course_id = c.id
                and v.state = 'published'
            )))
    );
$$;
