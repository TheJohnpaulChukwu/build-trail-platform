create policy checklist_answers_select_self_active
  on public.checklist_answers
  for select to buildtrail_user
  using (
    user_id = (select private.current_app_user_id())
    and (select private.is_active_user())
  );
