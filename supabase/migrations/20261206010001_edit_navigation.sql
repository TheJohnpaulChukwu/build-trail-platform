-- Generated from database/migrations/core/20261206010001_edit_navigation.sql; edit the source and run npm run db:prepare.
create function private.edit_navigation(operation text, command jsonb)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
  as $$
<<navigation>>
declare
  actor uuid := private.current_app_user_id();
  request_id uuid := gen_random_uuid();
  attempted_at timestamptz;
  account_state text;
  quota private.user_quotas%rowtype;
  enrollment public.enrollments%rowtype;
  receipt private.mutation_receipts%rowtype;
  selected_course public.courses%rowtype;
  command_valid boolean;
  canonical_command jsonb;
  command_hash text;
  mutation_id uuid;
  course_id uuid;
  version_id uuid;
  lesson_id uuid;
  section_id uuid;
  expected_epoch bigint;
  retry_after integer;
  has_enrollment boolean;
  inserted_enrollments integer := 0;
  expected_navigation_revision bigint;
  expanded_ids uuid[];
  navigation_changed boolean;
  workspace_changed boolean;
  result jsonb;
begin
  if actor is null then
    return private.study_failure('UNAUTHENTICATED', 'Authentication required', request_id);
  end if;
  -- Shared profile locks allow ordinary writes while blocking account deletion.
  select profile.account_state into account_state
  from public.profiles as profile
  where profile.user_id = actor
  for share;
  if account_state is distinct from 'active' then
    return private.study_failure('FORBIDDEN', 'Account unavailable', request_id);
  end if;
  select * into quota
  from private.user_quotas
  where user_id = actor
  for update;
  if not found then
    return private.study_failure('FORBIDDEN', 'Account unavailable', request_id);
  end if;
  attempted_at := clock_timestamp();
  retry_after := private.consume_study_token(actor, 'request', attempted_at);
  if retry_after > 0 then
    return private.study_failure('RATE_LIMITED', 'Request limit reached', request_id, null, retry_after);
  end if;

  command_valid := private.valid_navigation_command(operation, command);
  if command_valid then
    mutation_id := (command ->> 'mutationId')::uuid;
    course_id := (command ->> 'courseId')::uuid;
    version_id := (command ->> 'versionId')::uuid;
    lesson_id := (command ->> 'lessonId')::uuid;
    section_id := (command ->> 'sectionId')::uuid;
    expected_epoch := (command ->> 'expectedWorkspaceEpoch')::bigint;
    if operation = 'save_navigation' then
      expected_navigation_revision := (command ->> 'expectedNavigationRevision')::bigint;
      expanded_ids := array(select value::uuid from jsonb_array_elements_text(command -> 'expandedMilestoneIds'));
    end if;
    canonical_command := command || jsonb_build_object('schemaVersion', 1);
    command_hash := encode(sha256(convert_to(jsonb_build_object(
      'operation', operation, 'command', canonical_command
    )::text, 'UTF8')), 'hex');
    -- Account serialization makes the receipt decision atomic with every study write.
    select * into receipt
    from private.mutation_receipts as saved
    where saved.user_id = actor
      and saved.mutation_id = navigation.mutation_id
      and saved.expires_at > attempted_at;
    if found and receipt.operation = edit_navigation.operation and receipt.request_hash = command_hash then
      select * into enrollment
      from public.enrollments as saved
      where saved.user_id = actor and saved.course_id = navigation.course_id;
      result := receipt.result || jsonb_build_object(
        'requestId', request_id,
        'replayed', true,
        'workspaceChanged', enrollment.workspace_epoch::text is distinct from receipt.result #>> '{data,workspaceEpoch}'
      );
      if enrollment.workspace_epoch::text is distinct from receipt.result #>> '{data,workspaceEpoch}' then
        result := result || jsonb_build_object('currentWorkspaceEpoch', enrollment.workspace_epoch::text);
      end if;
      return result;
    end if;
  end if;

  -- Replays use only the request bucket; all other account attempts use both.
  retry_after := private.consume_study_token(actor, 'study', attempted_at);
  if retry_after > 0 then
    return private.study_failure('RATE_LIMITED', 'Study write limit reached', request_id, null, retry_after);
  end if;
  if not command_valid then
    return private.study_failure('INVALID_INPUT', 'Invalid navigation command', request_id);
  end if;
  if receipt.user_id is not null then
    return private.study_failure('IDEMPOTENCY_MISMATCH', 'Mutation identifier already used', request_id);
  end if;

  select * into enrollment
  from public.enrollments as saved
  where saved.user_id = actor and saved.course_id = navigation.course_id
  for update;
  has_enrollment := found;
  if expected_epoch <> coalesce(enrollment.workspace_epoch, 0) then
    return private.study_failure(
      'WORKSPACE_CHANGED', 'Workspace changed', request_id, coalesce(enrollment.workspace_epoch, 0)::text
    );
  end if;

  if operation = 'save_navigation'
    and expected_navigation_revision <> coalesce(enrollment.navigation_revision, 0)
  then
    return private.study_failure('CONFLICT', 'Navigation changed', request_id);
  end if;

  -- Keep publication/withdrawal stable while validating the requested edition.
  select * into selected_course
  from public.courses as course
  where course.id = navigation.course_id
  for share;
  if not found or version_id is distinct from
    coalesce(enrollment.pinned_version_id, selected_course.active_version_id)
  then
    return private.study_failure('NOT_FOUND', 'Navigation unavailable', request_id);
  end if;
  -- Retained expanded groups remain private editable state after withdrawal.
  -- Resume requires readable content, even for an existing enrollment.
  if (operation = 'touch_resume' or not has_enrollment) and (
    selected_course.visibility <> 'listed' or not exists (
      select 1 from public.course_versions as active_version
      where active_version.course_id = navigation.course_id
        and active_version.id = selected_course.active_version_id
        and active_version.state = 'published'
    )
  ) then
    return private.study_failure('NOT_FOUND', 'Navigation unavailable', request_id);
  end if;
  if not exists (
    select 1 from public.course_versions as version
    where version.course_id = navigation.course_id
      and version.id = navigation.version_id and version.state = 'published'
  ) then
    return private.study_failure('NOT_FOUND', 'Navigation unavailable', request_id);
  end if;
  if operation = 'touch_resume' then
    if not exists (
      select 1 from public.lesson_versions as lesson
      where lesson.course_id = navigation.course_id
        and lesson.version_id = navigation.version_id
        and lesson.lesson_id = navigation.lesson_id
    ) or (section_id is not null and not exists (
      select 1 from public.item_versions as section
      where section.course_id = navigation.course_id
        and section.version_id = navigation.version_id
        and section.lesson_id = navigation.lesson_id
        and section.item_id = section_id and section.kind = 'section'
    )) then
      return private.study_failure('NOT_FOUND', 'Lesson unavailable', request_id);
    end if;
  elsif exists (
    select 1 from unnest(expanded_ids) as expanded(id)
    where not exists (
      select 1 from public.milestone_versions as milestone
      where milestone.course_id = navigation.course_id
        and milestone.version_id = navigation.version_id
        and milestone.milestone_id = expanded.id
    )
  ) then
    return private.study_failure('NOT_FOUND', 'Milestone unavailable', request_id);
  end if;

  navigation_changed := operation = 'save_navigation'
    and expanded_ids is distinct from coalesce(enrollment.expanded_milestone_ids, '{}'::uuid[]);
  -- Each new resume command records DB activity time; receipt replay never touches it.
  workspace_changed := not has_enrollment or operation = 'touch_resume' or navigation_changed;
  if not has_enrollment and quota.enrollment_count >= 1000 then
    return private.study_failure('QUOTA_EXCEEDED', 'Study capacity reached', request_id);
  end if;
  if (workspace_changed and enrollment.workspace_revision = 9223372036854775807)
    or (navigation_changed and enrollment.navigation_revision = 9223372036854775807)
  then
    return private.study_failure('RETRYABLE_FAILURE', 'Study update unavailable', request_id);
  end if;

  if not has_enrollment then
    insert into public.enrollments(user_id, course_id, pinned_version_id)
    values (actor, course_id, selected_course.active_version_id)
    on conflict on constraint enrollments_pkey do nothing;
    get diagnostics inserted_enrollments = row_count;
    select * into strict enrollment
    from public.enrollments as saved
    where saved.user_id = actor and saved.course_id = navigation.course_id
    for update;
  end if;
  if inserted_enrollments > 0 then
    update private.user_quotas as saved
    set enrollment_count = saved.enrollment_count + inserted_enrollments
    where saved.user_id = actor;
  end if;
  if workspace_changed then
    update public.enrollments as saved
    set last_lesson_id = case when operation = 'touch_resume' then lesson_id else saved.last_lesson_id end,
      last_section_id = case when operation = 'touch_resume' then section_id else saved.last_section_id end,
      last_activity_at = case when operation = 'touch_resume' then attempted_at else saved.last_activity_at end,
      expanded_milestone_ids = case when operation = 'save_navigation' then expanded_ids else saved.expanded_milestone_ids end,
      navigation_revision = saved.navigation_revision + case when navigation_changed then 1 else 0 end,
      workspace_revision = saved.workspace_revision + 1
    where saved.user_id = actor and saved.course_id = navigation.course_id
    returning * into enrollment;
  end if;

  result := jsonb_build_object(
    'ok', true,
    'mutationId', mutation_id,
    'replayed', false,
    'workspaceChanged', false,
    'data', jsonb_build_object(
      'courseId', course_id,
      'versionId', enrollment.pinned_version_id,
      'workspaceEpoch', enrollment.workspace_epoch::text,
      'workspaceRevision', enrollment.workspace_revision::text,
      'navigationRevision', enrollment.navigation_revision::text,
      'lastLessonId', enrollment.last_lesson_id,
      'lastSectionId', enrollment.last_section_id,
      'expandedMilestoneIds', enrollment.expanded_milestone_ids,
      'lastActivityAt', to_char(enrollment.last_activity_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )
  );
  insert into private.mutation_receipts as saved(
    user_id, mutation_id, operation, request_hash, result, created_at, expires_at
  ) values (
    actor, mutation_id, operation, command_hash, result,
    attempted_at, attempted_at + interval '168 hours'
  )
  on conflict on constraint mutation_receipts_pkey do update
  set operation = excluded.operation,
    request_hash = excluded.request_hash,
    result = excluded.result,
    created_at = excluded.created_at,
    expires_at = excluded.expires_at
  where saved.expires_at <= attempted_at;
  -- Cleanup is bounded per successful request; the expiry index also supports operators.
  delete from private.mutation_receipts as expired
  where expired.user_id = actor and expired.mutation_id in (
    select saved.mutation_id from private.mutation_receipts as saved
    where saved.user_id = actor and saved.expires_at <= attempted_at
    order by saved.expires_at, saved.mutation_id
    limit 100
  );
  return result || jsonb_build_object('requestId', request_id);
end
$$;
