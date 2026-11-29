-- Generated from database/migrations/core/20261130010004_progress_read_policy.sql; edit the source and run npm run db:prepare.
create policy lesson_progress_select_self_active
  on public.lesson_progress
  for select to buildtrail_user
  using (
    user_id = (select private.current_app_user_id())
    and (select private.is_active_user())
  );
