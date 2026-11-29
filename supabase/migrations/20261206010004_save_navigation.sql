-- Generated from database/migrations/core/20261206010004_save_navigation.sql; edit the source and run npm run db:prepare.
create function public.save_navigation(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_navigation('save_navigation', command);
$$;
