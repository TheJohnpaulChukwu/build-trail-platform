-- Generated from database/migrations/core/20261201010004_set_review_flag.sql; edit the source and run npm run db:prepare.
create function public.set_review_flag(command jsonb)
  returns jsonb
  language sql
  security definer
  set search_path = ''
  as $$
  select private.edit_lesson_progress('set_review_flag', command);
$$;
