create function public.save_navigation(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_navigation('save_navigation', command);
$$;
