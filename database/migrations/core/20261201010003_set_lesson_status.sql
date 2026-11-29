create function public.set_lesson_status(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_lesson_progress('set_lesson_status', command);
$$;
