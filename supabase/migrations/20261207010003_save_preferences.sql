-- Generated from database/migrations/core/20261207010003_save_preferences.sql; edit the source and run npm run db:prepare.
create function public.save_preferences(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_account_settings('save_preferences', command);
$$;
