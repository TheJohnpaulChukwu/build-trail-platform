-- Generated from database/migrations/core/20261204010003_evidence_read_policy.sql; edit the source and run npm run db:prepare.
create policy lesson_evidence_select_self_active
  on public.lesson_evidence
  for select to buildtrail_user
  using (
    user_id = (select private.current_app_user_id())
    and (select private.is_active_user())
  );
