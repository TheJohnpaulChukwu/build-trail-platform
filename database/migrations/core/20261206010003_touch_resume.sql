create function public.touch_resume(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_navigation('touch_resume', command);
$$;
