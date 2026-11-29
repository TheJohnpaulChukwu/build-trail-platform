create function public.set_review_flag(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_lesson_progress('set_review_flag', command);
$$;
