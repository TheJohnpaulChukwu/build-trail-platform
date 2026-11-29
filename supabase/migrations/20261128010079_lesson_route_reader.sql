-- Generated from database/migrations/core/20261128010079_lesson_route_reader.sql; edit the source and run npm run db:prepare.
-- A known lesson identity does not make its not-yet-published slug public.
create function private.can_read_lesson_route(target_course uuid, target_lesson uuid, target_slug text)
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
        and l.slug = target_slug
        and private.can_read_version(l.version_id)
    );
$$;
