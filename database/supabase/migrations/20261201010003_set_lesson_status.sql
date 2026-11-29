-- Generated from database/migrations/core/20261201010003_set_lesson_status.sql; edit the source and run npm run db:prepare.
create function public.set_lesson_status(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_lesson_progress('set_lesson_status', command);
$$;
