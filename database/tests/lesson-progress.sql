begin;
-- CONTENT_FIXTURE
set constraints all immediate;
insert into private.app_users(id)
values ('13000000-0000-4000-8000-000000000001');

-- A transaction-local test adapter exercises the ordinary PostgreSQL core.
create or replace function private.current_app_user_id()
  returns uuid
  language sql
  stable
  security definer
  set search_path = ''
  as $$
  select nullif(current_setting('buildtrail_test.actor', true), '')::uuid;
$$;
do $$
begin
  assert not has_function_privilege('buildtrail_user',
    'private.edit_lesson_progress(text,jsonb)', 'execute'), 'transaction helper is private';
  assert not has_function_privilege('buildtrail_user',
    'private.valid_progress_command(text,jsonb)', 'execute'), 'validator is private';
end
$$;
set local role buildtrail_user;
do $$
begin
  assert public.set_lesson_status('{}') #>> '{error,code}' = 'UNAUTHENTICATED',
    'missing identity denies status writes';
  assert public.set_review_flag('{}') #>> '{error,code}' = 'UNAUTHENTICATED',
    'missing identity denies review writes';
end
$$;
select set_config('buildtrail_test.actor', '13000000-0000-4000-8000-000000000001', true);
do $$
declare
  command jsonb := jsonb_build_object(
    'schemaVersion', 1,
    'mutationId', gen_random_uuid(),
    'courseId', 'c1000000-0000-4000-8000-000000000001',
    'expectedWorkspaceEpoch', '0',
    'expectedRevision', '0',
    'versionId', 'd1000000-0000-4000-8000-000000000001',
    'lessonId', 'e1000000-0000-4000-8000-000000000001',
    'status', 'completed'
  );
  completed jsonb;
  reviewed jsonb;
  reversed jsonb;
  replayed jsonb;
begin
  completed := public.set_lesson_status(command);
  assert completed -> 'ok' = 'true', 'vanilla PostgreSQL completes a lesson';
  assert completed #>> '{data,revision}' = '1', 'initial completion revision';
  assert completed #>> '{data,completedVersionId}' = command ->> 'versionId', 'completion pins edition';
  assert completed #>> '{data,completedAt}' is not null, 'completion uses database time';
  reviewed := public.set_review_flag((command - 'status' - 'versionId') || jsonb_build_object(
    'mutationId', gen_random_uuid(), 'expectedRevision', '1', 'needsReview', true
  ));
  assert reviewed -> 'ok' = 'true', 'vanilla PostgreSQL sets review flag';
  assert reviewed #>> '{data,revision}' = '2', 'review advances progress revision';
  assert reviewed #>> '{data,completedAt}' = completed #>> '{data,completedAt}', 'review retains completion time';
  assert reviewed #>> '{data,status}' = 'completed', 'review retains status';
  reversed := public.set_lesson_status(command || jsonb_build_object(
    'mutationId', gen_random_uuid(), 'expectedRevision', '2', 'status', 'in_progress'
  ));
  assert reversed -> 'ok' = 'true', 'completion can be reversed';
  assert reversed #>> '{data,completedAt}' is null, 'reverse clears completion time';
  assert reversed #>> '{data,completedVersionId}' is null, 'reverse clears completion edition';
  assert reversed #>> '{data,needsReview}' = 'true', 'reverse preserves review flag';
  replayed := public.set_lesson_status(command);
  assert replayed -> 'replayed' = 'true', 'original status command replays';
  assert replayed -> 'data' = completed -> 'data', 'replay acknowledges original state';
  assert public.set_lesson_status(command || jsonb_build_object('mutationId', gen_random_uuid()))
    #>> '{error,code}' = 'CONFLICT', 'stale CAS cannot overwrite work';
end
$$;
reset role;
do $$
begin
  assert to_regnamespace('auth') is null, 'progress edits require no provider schema';
  assert (select study_record_count = 1 and enrollment_count = 1 from private.user_quotas
    where user_id = '13000000-0000-4000-8000-000000000001'), 'edits do not inflate quotas';
  assert (select workspace_revision = 3 and navigation_revision = 0 and last_lesson_id is null
    and last_activity_at is null from public.enrollments
    where user_id = '13000000-0000-4000-8000-000000000001'), 'edits preserve navigation and advance workspace once';
end
$$;
rollback;
