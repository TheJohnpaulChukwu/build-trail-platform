-- Generated from database/migrations/core/20261207010004_save_profile_name.sql; edit the source and run npm run db:prepare.
create function public.save_profile_name(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_account_settings('save_profile_name', command);
$$;
