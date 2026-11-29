-- Generated from database/migrations/core/20261128010023_version_reader.sql; edit the source and run npm run db:prepare.
create function private.can_read_version(target uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $$
  select
    exists (
      select 1
      from public.course_versions v
        join public.courses c on c.id = v.course_id
      where v.id = target
        and (private.is_platform_owner()
          or (v.state = 'published'
            and c.visibility = 'listed'
            and exists (
              select 1
              from public.course_versions a
              where a.id = c.active_version_id
                and a.course_id = c.id
                and a.state = 'published'
            )))
    );
$$;
