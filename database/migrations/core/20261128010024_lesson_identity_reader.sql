create function private.can_read_lesson_identity(target_course uuid, target_lesson uuid)
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $$
  select
    private.is_platform_owner()
    or exists (
      select 1
      from public.lesson_versions l
      where l.course_id = target_course
        and l.lesson_id = target_lesson
        and private.can_read_version(l.version_id)
    );
$$;
