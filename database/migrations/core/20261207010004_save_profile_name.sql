create function public.save_profile_name(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_account_settings('save_profile_name', command);
$$;
