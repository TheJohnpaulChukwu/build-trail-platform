-- Generated from database/migrations/core/20261205010003_checklists_read_policy.sql; edit the source and run npm run db:prepare.
create policy checklist_answers_select_self_active
  on public.checklist_answers
  for select to buildtrail_user
  using (
    user_id = (select private.current_app_user_id())
    and (select private.is_active_user())
  );
