-- Generated from database/migrations/core/20261206010003_touch_resume.sql; edit the source and run npm run db:prepare.
create function public.touch_resume(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_navigation('touch_resume', command);
$$;
