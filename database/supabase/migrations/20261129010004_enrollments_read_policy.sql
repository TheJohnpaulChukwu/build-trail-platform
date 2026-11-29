-- Generated from database/migrations/core/20261129010004_enrollments_read_policy.sql; edit the source and run npm run db:prepare.
create policy enrollments_select_self_active
  on public.enrollments
  for select to buildtrail_user
  using (
    user_id = (select private.current_app_user_id())
    and (select private.is_active_user())
  );
