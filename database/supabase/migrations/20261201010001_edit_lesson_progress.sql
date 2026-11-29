-- Generated from database/migrations/core/20261201010001_edit_lesson_progress.sql; edit the source and run npm run db:prepare.
create function private.edit_lesson_progress(operation text, command jsonb)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
  as $$
<<edit_progress>>
declare
  actor uuid := private.current_app_user_id();
  request_id uuid := gen_random_uuid();
  attempted_at timestamptz;
  account_state text;
  quota private.user_quotas%rowtype;
  enrollment public.enrollments%rowtype;
  progress public.lesson_progress%rowtype;
  receipt private.mutation_receipts%rowtype;
  selected_course public.courses%rowtype;
  command_valid boolean;
  canonical_command jsonb;
  command_hash text;
  mutation_id uuid;
  course_id uuid;
  version_id uuid;
  lesson_id uuid;
  expected_revision bigint;
  desired_status text;
  desired_review boolean;
  changed boolean;
  readable boolean;
  expected_epoch bigint;
  retry_after integer;
  has_enrollment boolean;
  has_progress boolean;
  inserted_enrollments integer := 0;
  inserted_progress integer := 0;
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

  command_valid := private.valid_progress_command(operation, command);
  if command_valid then
    mutation_id := (command ->> 'mutationId')::uuid;
    course_id := (command ->> 'courseId')::uuid;
    version_id := (command ->> 'versionId')::uuid;
    lesson_id := (command ->> 'lessonId')::uuid;
    expected_revision := (command ->> 'expectedRevision')::bigint;
    expected_epoch := (command ->> 'expectedWorkspaceEpoch')::bigint;
    canonical_command := command || jsonb_build_object('schemaVersion', 1);
    command_hash := encode(sha256(convert_to(jsonb_build_object(
      'operation', operation, 'command', canonical_command
    )::text, 'UTF8')), 'hex');
    -- Account serialization makes the receipt decision atomic with every study write.
    select * into receipt
    from private.mutation_receipts as saved
    where saved.user_id = actor
      and saved.mutation_id = edit_progress.mutation_id
      and saved.expires_at > attempted_at;
    if found and receipt.operation = edit_lesson_progress.operation and receipt.request_hash = command_hash then
      select * into enrollment
      from public.enrollments as saved
      where saved.user_id = actor and saved.course_id = edit_progress.course_id;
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
    return private.study_failure('INVALID_INPUT', 'Invalid progress command', request_id);
  end if;
  if receipt.user_id is not null then
    return private.study_failure('IDEMPOTENCY_MISMATCH', 'Mutation identifier already used', request_id);
  end if;

  select * into enrollment
  from public.enrollments as saved
  where saved.user_id = actor and saved.course_id = edit_progress.course_id
  for update;
  has_enrollment := found;
  if expected_epoch <> coalesce(enrollment.workspace_epoch, 0) then
    return private.study_failure(
      'WORKSPACE_CHANGED', 'Workspace changed', request_id, coalesce(enrollment.workspace_epoch, 0)::text
    );
  end if;

  select * into progress
  from public.lesson_progress as saved
  where saved.user_id = actor
    and saved.course_id = edit_progress.course_id
    and saved.lesson_id = edit_progress.lesson_id
  for update;
  has_progress := found;
  if expected_revision <> coalesce(progress.revision, 0) then
    return private.study_failure('CONFLICT', 'Progress changed', request_id);
  end if;

  -- Hold visibility stable while checking new records and completion permission.
  select * into selected_course
  from public.courses as course
  where course.id = edit_progress.course_id
  for share;
  if not found then
    return private.study_failure('NOT_FOUND', 'Lesson unavailable', request_id);
  end if;
  if operation = 'set_review_flag' then
    version_id := coalesce(enrollment.pinned_version_id, selected_course.active_version_id);
  end if;
  if version_id is null
    or version_id is distinct from coalesce(enrollment.pinned_version_id, selected_course.active_version_id)
  then
    return private.study_failure('NOT_FOUND', 'Lesson unavailable', request_id);
  end if;
  readable := selected_course.visibility = 'listed' and exists (
    select 1 from public.course_versions as active_version
    where active_version.id = selected_course.active_version_id
      and active_version.course_id = edit_progress.course_id
      and active_version.state = 'published'
  ) and exists (
    select 1 from public.lesson_versions as lesson
    join public.course_versions as version on version.id = lesson.version_id
      and version.course_id = lesson.course_id
    where lesson.course_id = edit_progress.course_id
      and lesson.version_id = edit_progress.version_id
      and lesson.lesson_id = edit_progress.lesson_id
      and version.state = 'published'
  );
  -- Retained private records remain editable; new records and completion need readable content.
  if (not has_progress or (operation = 'set_lesson_status' and command ->> 'status' = 'completed'))
    and not readable
  then
    return private.study_failure('NOT_FOUND', 'Lesson unavailable', request_id);
  end if;
  desired_status := case when operation = 'set_lesson_status' then command ->> 'status'
    else coalesce(progress.status, 'not_started') end;
  desired_review := case when operation = 'set_review_flag' then (command ->> 'needsReview')::boolean
    else coalesce(progress.needs_review, false) end;
  changed := not has_progress or progress.status is distinct from desired_status
    or progress.needs_review is distinct from desired_review;
  if (not has_enrollment and quota.enrollment_count >= 1000)
    or (not has_progress and quota.study_record_count >= 10000)
  then
    return private.study_failure('QUOTA_EXCEEDED', 'Study capacity reached', request_id);
  end if;
  if changed and (enrollment.workspace_revision = 9223372036854775807
    or progress.revision = 9223372036854775807)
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
    where saved.user_id = actor and saved.course_id = edit_progress.course_id
    for update;
  end if;
  if not has_progress then
    insert into public.lesson_progress(
      user_id, course_id, lesson_id, status, needs_review, completed_at, completed_version_id, updated_at
    ) values (
      actor, course_id, lesson_id, desired_status, desired_review,
      case when desired_status = 'completed' then attempted_at end,
      case when desired_status = 'completed' then version_id end,
      attempted_at
    );
    get diagnostics inserted_progress = row_count;
  elsif changed then
    update public.lesson_progress as saved
    set status = desired_status,
      needs_review = desired_review,
      completed_at = case
        when desired_status <> 'completed' then null
        when saved.status = 'completed' then saved.completed_at
        else attempted_at
      end,
      completed_version_id = case
        when desired_status <> 'completed' then null
        when saved.status = 'completed' then saved.completed_version_id
        else version_id
      end,
      revision = saved.revision + 1,
      updated_at = attempted_at
    where saved.user_id = actor
      and saved.course_id = edit_progress.course_id
      and saved.lesson_id = edit_progress.lesson_id;
  end if;
  select * into strict progress
  from public.lesson_progress as saved
  where saved.user_id = actor
    and saved.course_id = edit_progress.course_id
    and saved.lesson_id = edit_progress.lesson_id;

  update private.user_quotas as saved
  set enrollment_count = saved.enrollment_count + inserted_enrollments,
    study_record_count = saved.study_record_count + inserted_progress
  where saved.user_id = actor;
  if changed then
    update public.enrollments as saved
    set workspace_revision = saved.workspace_revision + 1
    where saved.user_id = actor and saved.course_id = edit_progress.course_id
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
      'lessonId', lesson_id,
      'workspaceEpoch', enrollment.workspace_epoch::text,
      'workspaceRevision', enrollment.workspace_revision::text,
      'navigationRevision', enrollment.navigation_revision::text,
      'lastLessonId', enrollment.last_lesson_id,
      'lastSectionId', enrollment.last_section_id,
      'expandedMilestoneIds', enrollment.expanded_milestone_ids,
      'status', progress.status,
      'completedAt', to_char(progress.completed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'completedVersionId', progress.completed_version_id,
      'needsReview', progress.needs_review,
      'revision', progress.revision::text,
      'updatedAt', to_char(progress.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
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
