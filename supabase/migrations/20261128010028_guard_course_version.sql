-- Generated from database/migrations/core/20261128010028_guard_course_version.sql; edit the source and run npm run db:prepare.
create function private.guard_course_version()
  returns trigger
  language plpgsql
  security definer
  set search_path = ''
  as $$
begin
  if tg_op = 'INSERT' then
    if new.state <> 'draft' then
      raise exception
        using errcode = '23514', message = 'Version must start as draft';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if old.state in ('ready', 'published') then
      raise exception
        using errcode = '23514', message = 'Accepted version must be retained';
    end if;
    return old;
  end if;
  if old.id <> new.id or old.course_id <> new.course_id then
    raise exception
      using errcode = '23514', message = 'Version identity cannot change';
  end if;
  if old.state in ('ready', 'published') then
    if new is not distinct from old then
      return new;
    end if;
    if old.state = 'ready'
      and new.state = 'published'
      and new.published_at is not null
      and (to_jsonb(new) - array['state', 'published_at']) = (to_jsonb(old) - array['state', 'published_at'])
    then
      return new;
    end if;
    raise exception
      using errcode = '23514', message = 'Accepted version is immutable';
  end if;
  if old.state = 'invalid' and new.state <> 'invalid' then
    raise exception
      using errcode = '23514', message = 'Invalid version is terminal; create a new version';
  end if;
  if new.state = 'published' then
    raise exception
      using errcode = '23514', message = 'Publication requires ready snapshot';
  end if;
  if new.state = 'ready' then
    if not exists (
      select 1
      from public.lesson_versions
      where version_id = new.id
    ) then
      raise exception
        using errcode = '23514', message = 'Ready version requires a lesson';
    end if;
    if exists (
      select 1
      from public.lesson_versions l
      where l.version_id = new.id
        and not exists (
          select 1
          from public.lesson_routes r
          where r.course_id = l.course_id
            and r.lesson_id = l.lesson_id
            and r.slug = l.slug
        )
    ) then
      raise exception
        using errcode = '23514', message = 'Lesson route registry incomplete';
    end if;
    if coalesce((
      select
        octet_length(jsonb_agg(to_jsonb(s) order by s.document_id)::text)
      from public.search_documents s
      where version_id = new.id
    ), 2) > 2097152 then
      raise exception
        using errcode = '23514', message = 'Serialized search index exceeds limit';
    end if;
  end if;
  return new;
end
$$;
