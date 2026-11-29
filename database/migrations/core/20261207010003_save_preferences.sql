create function public.save_preferences(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_account_settings('save_preferences', command);
$$;
