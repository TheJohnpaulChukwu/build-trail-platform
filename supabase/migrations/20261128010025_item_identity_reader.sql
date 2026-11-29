-- Generated from database/migrations/core/20261128010025_item_identity_reader.sql; edit the source and run npm run db:prepare.
create function private.can_read_item_identity(target_course uuid, target_lesson uuid, target_item uuid)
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
      from public.item_versions i
      where i.course_id = target_course
        and i.lesson_id = target_lesson
        and i.item_id = target_item
        and private.can_read_version(i.version_id)
    );
$$;
