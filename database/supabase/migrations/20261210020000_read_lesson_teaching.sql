-- Generated from database/migrations/providers/supabase/20261210020000_read_lesson_teaching.sql; edit the source and run npm run db:prepare.
create function public.read_lesson_teaching(target_course_id uuid, target_version_id uuid, target_lesson_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
  as $$
begin
  perform set_config('response.headers', '[{"Cache-Control":"no-store"}]', true);
  return private.read_lesson_teaching(target_course_id, target_version_id, target_lesson_id);
end;
$$;
