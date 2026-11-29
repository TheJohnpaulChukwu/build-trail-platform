-- Generated from database/migrations/core/20261208010000_read_workspace.sql; edit the source and run npm run db:prepare.
create function private.read_workspace(target_course_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
  as $$
declare
  actor uuid := private.current_app_user_id();
  enrollment public.enrollments%rowtype;
  version_id uuid;
begin
  if actor is null or not exists (
    select 1 from public.profiles p
    join private.user_quotas q on q.user_id = p.user_id
    where p.user_id = actor and p.account_state = 'active'
  ) then
    raise exception using errcode = '42501', message = 'Account unavailable';
  end if;

  -- STABLE reads share the calling statement's snapshot. No locks or writes:
  -- a subsequent save still checks its own epoch and revision authoritatively.
  select * into enrollment from public.enrollments
  where user_id = actor and course_id = target_course_id;
  if found then
    version_id := enrollment.pinned_version_id;
  else
    -- Owner capability does not grant a virtual learner workspace for hidden content.
    select c.active_version_id into version_id
    from public.courses c
    join public.course_versions v on v.course_id = c.id and v.id = c.active_version_id
    where c.id = target_course_id and c.visibility = 'listed' and v.state = 'published';
    if not found then
      raise exception using errcode = 'P0002', message = 'Not found';
    end if;
  end if;

  return jsonb_build_object(
    'courseId', target_course_id,
    'versionId', version_id,
    'workspaceEpoch', coalesce(enrollment.workspace_epoch::text, '0'),
    'workspaceRevision', coalesce(enrollment.workspace_revision::text, '0'),
    'navigationRevision', coalesce(enrollment.navigation_revision::text, '0'),
    'lastLessonId', enrollment.last_lesson_id,
    'lastSectionId', enrollment.last_section_id,
    'expandedMilestoneIds', coalesce(to_jsonb(enrollment.expanded_milestone_ids), '[]'::jsonb),
    'lastActivityAt', to_char(enrollment.last_activity_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')
  );
end;
$$;
