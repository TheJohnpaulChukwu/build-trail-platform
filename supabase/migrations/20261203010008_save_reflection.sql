-- Generated from database/migrations/core/20261203010008_save_reflection.sql; edit the source and run npm run db:prepare.
create function public.save_reflection(command jsonb)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
  as $$
<<save_reflection>>
declare
  actor uuid := private.current_app_user_id();
  request_id uuid := gen_random_uuid();
  attempted_at timestamptz;
  account_state text;
  quota private.user_quotas%rowtype;
  enrollment public.enrollments%rowtype;
  answer public.reflection_answers%rowtype;
  receipt private.mutation_receipts%rowtype;
  selected_course public.courses%rowtype;
  command_valid boolean;
  canonical_command jsonb;
  command_hash text;
  mutation_id uuid;
  course_id uuid;
  version_id uuid;
  lesson_id uuid;
  item_id uuid;
  expected_revision bigint;
  answer_body text;
  byte_delta bigint;
  changed boolean;
  readable boolean;
  expected_epoch bigint;
  retry_after integer;
  has_enrollment boolean;
  has_answer boolean;
  inserted_enrollments integer := 0;
  inserted_answers integer := 0;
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

  command_valid := private.valid_save_reflection_command(command);
  if command_valid then
    mutation_id := (command ->> 'mutationId')::uuid;
    course_id := (command ->> 'courseId')::uuid;
    answer_body := command ->> 'body';
    lesson_id := (command ->> 'lessonId')::uuid;
    item_id := (command ->> 'itemId')::uuid;
    expected_revision := (command ->> 'expectedRevision')::bigint;
    expected_epoch := (command ->> 'expectedWorkspaceEpoch')::bigint;
    canonical_command := command || jsonb_build_object('schemaVersion', 1);
    command_hash := encode(sha256(convert_to(jsonb_build_object(
      'operation', 'save_reflection', 'command', canonical_command
    )::text, 'UTF8')), 'hex');
    -- Account serialization makes the receipt decision atomic with every study write.
    select * into receipt
    from private.mutation_receipts as saved
    where saved.user_id = actor
      and saved.mutation_id = save_reflection.mutation_id
      and saved.expires_at > attempted_at;
    if found and receipt.operation = 'save_reflection' and receipt.request_hash = command_hash then
      select * into enrollment
      from public.enrollments as saved
      where saved.user_id = actor and saved.course_id = save_reflection.course_id;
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
    return private.study_failure('INVALID_INPUT', 'Invalid reflection command', request_id);
  end if;
  if receipt.user_id is not null then
    return private.study_failure('IDEMPOTENCY_MISMATCH', 'Mutation identifier already used', request_id);
  end if;

  select * into enrollment
  from public.enrollments as saved
  where saved.user_id = actor and saved.course_id = save_reflection.course_id
  for update;
  has_enrollment := found;
  if expected_epoch <> coalesce(enrollment.workspace_epoch, 0) then
    return private.study_failure(
      'WORKSPACE_CHANGED', 'Workspace changed', request_id, coalesce(enrollment.workspace_epoch, 0)::text
    );
  end if;

  select * into answer
  from public.reflection_answers as saved
  where saved.user_id = actor
    and saved.course_id = save_reflection.course_id
    and saved.lesson_id = save_reflection.lesson_id
    and saved.item_id = save_reflection.item_id
  for update;
  has_answer := found;
  if expected_revision <> coalesce(answer.revision, 0) then
    return private.study_failure('CONFLICT', 'Reflection changed', request_id);
  end if;

  -- Hold visibility stable while checking permission to create an answer.
  select * into selected_course
  from public.courses as course
  where course.id = save_reflection.course_id
  for share;
  if not found then
    return private.study_failure('NOT_FOUND', 'Lesson unavailable', request_id);
  end if;
  version_id := coalesce(enrollment.pinned_version_id, selected_course.active_version_id);
  readable := selected_course.visibility = 'listed' and exists (
    select 1 from public.course_versions as active_version
    where active_version.id = selected_course.active_version_id
      and active_version.course_id = save_reflection.course_id
      and active_version.state = 'published'
  ) and exists (
    select 1 from public.lesson_versions as lesson
    join public.course_versions as version on version.id = lesson.version_id
      and version.course_id = lesson.course_id
    where lesson.course_id = save_reflection.course_id
      and lesson.version_id = save_reflection.version_id
      and lesson.lesson_id = save_reflection.lesson_id
      and version.state = 'published'
  ) and exists (
    select 1 from public.item_versions as item
    where item.course_id = save_reflection.course_id
      and item.version_id = save_reflection.version_id
      and item.lesson_id = save_reflection.lesson_id
      and item.item_id = save_reflection.item_id
      and item.kind = 'reflection'
  );
  -- Existing answers remain editable after withdrawal without granting public content access.
  if not has_answer and not readable then
    return private.study_failure('NOT_FOUND', 'Lesson unavailable', request_id);
  end if;
  changed := not has_answer or answer.body is distinct from answer_body;
  byte_delta := octet_length(answer_body) - coalesce(octet_length(answer.body), 0);
  if quota.text_bytes + byte_delta > 10485760 then
    return private.study_failure('QUOTA_EXCEEDED', 'Text capacity reached', request_id);
  end if;
  -- Fail closed if trusted maintenance has left accounting inconsistent.
  if quota.text_bytes + byte_delta < 0 then
    return private.study_failure('RETRYABLE_FAILURE', 'Study update unavailable', request_id);
  end if;
  if (not has_enrollment and quota.enrollment_count >= 1000)
    or (not has_answer and quota.study_record_count >= 10000)
  then
    return private.study_failure('QUOTA_EXCEEDED', 'Study capacity reached', request_id);
  end if;
  if changed and (enrollment.workspace_revision = 9223372036854775807
    or answer.revision = 9223372036854775807)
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
    where saved.user_id = actor and saved.course_id = save_reflection.course_id
    for update;
  end if;
  if not has_answer then
    insert into public.reflection_answers(user_id, course_id, lesson_id, item_id, body, updated_at)
    values (actor, course_id, lesson_id, item_id, answer_body, attempted_at);
    get diagnostics inserted_answers = row_count;
  elsif changed then
    update public.reflection_answers as saved
    set body = answer_body,
      revision = saved.revision + 1,
      updated_at = attempted_at
    where saved.user_id = actor
      and saved.course_id = save_reflection.course_id
      and saved.lesson_id = save_reflection.lesson_id
      and saved.item_id = save_reflection.item_id;
  end if;
  select * into strict answer
  from public.reflection_answers as saved
  where saved.user_id = actor
    and saved.course_id = save_reflection.course_id
    and saved.lesson_id = save_reflection.lesson_id
    and saved.item_id = save_reflection.item_id;

  update private.user_quotas as saved
  set enrollment_count = saved.enrollment_count + inserted_enrollments,
    study_record_count = saved.study_record_count + inserted_answers,
    text_bytes = saved.text_bytes + byte_delta
  where saved.user_id = actor;
  if changed then
    update public.enrollments as saved
    set workspace_revision = saved.workspace_revision + 1
    where saved.user_id = actor and saved.course_id = save_reflection.course_id
    returning * into enrollment;
  end if;

  result := jsonb_build_object(
    'ok', true,
    'mutationId', mutation_id,
    'replayed', false,
    'workspaceChanged', false,
    'data', jsonb_build_object(
      'courseId', course_id,
      'lessonId', lesson_id,
      'itemId', item_id,
      'workspaceEpoch', enrollment.workspace_epoch::text,
      'workspaceRevision', enrollment.workspace_revision::text,
      'revision', answer.revision::text,
      'updatedAt', to_char(answer.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )
  );
  insert into private.mutation_receipts as saved(
    user_id, mutation_id, operation, request_hash, result, created_at, expires_at
  ) values (
    actor, mutation_id, 'save_reflection', command_hash, result,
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
