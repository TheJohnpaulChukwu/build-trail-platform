begin;
-- CONTENT_FIXTURE
set constraints all immediate;
insert into private.app_users(id)
values ('12000000-0000-4000-8000-000000000001');
insert into public.enrollments(user_id, course_id, pinned_version_id)
values (
  '12000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001',
  'd1000000-0000-4000-8000-000000000001'
);
insert into public.lesson_progress(user_id, course_id, lesson_id)
values (
  '12000000-0000-4000-8000-000000000001',
  'c1000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000001'
);
do $$
declare
  mutation text;
begin
  assert to_regnamespace('auth') is null, 'study schema must be provider independent';
  begin
    insert into private.mutation_receipts(user_id, mutation_id, operation, request_hash, result)
    values ('12000000-0000-4000-8000-000000000001', gen_random_uuid(), 'start_lesson', repeat('a',64), '{}');
    raise exception 'receipt without a successful acknowledgement accepted';
  exception when check_violation then
    null;
  end;
  assert exists (
    select 1 from public.lesson_progress
    where status = 'not_started' and revision = 1 and not needs_review
      and completed_at is null and completed_version_id is null
  ), 'progress defaults preserve explicit absent completion';
  foreach mutation in array array[
    $q$update public.lesson_progress set status='unknown'$q$,
    $q$update public.lesson_progress set revision=0$q$,
    $q$update public.lesson_progress set completed_at=now()$q$,
    $q$update public.lesson_progress set completed_version_id='d1000000-0000-4000-8000-000000000001'$q$,
    $q$update public.lesson_progress set status='completed'$q$,
    $q$update public.lesson_progress set status='completed', completed_at=now(), completed_version_id='d1000000-0000-4000-8000-000000000003'$q$,
    $q$update public.lesson_progress set lesson_id='e1000000-0000-4000-8000-000000000002'$q$,
    $q$update public.lesson_progress set user_id='12000000-0000-4000-8000-000000000002'$q$
  ] loop
    begin
      execute mutation;
      raise exception 'invalid progress accepted: %', mutation;
    exception when integrity_constraint_violation then
      null;
    end;
  end loop;
end
$$;
update public.lesson_progress
set status = 'completed',
  completed_at = now(),
  completed_version_id = 'd1000000-0000-4000-8000-000000000001',
  needs_review = true,
  revision = 9007199254740993;
do $$
begin
  assert exists (
    select 1 from public.lesson_progress
    where status = 'completed' and needs_review and revision = 9007199254740993
  ), 'completed progress supports bigint revisions without truncation';
  assert not has_table_privilege('buildtrail_user', 'public.lesson_progress', 'insert'),
    'learners cannot bypass RPC on progress insertion';
  assert not has_table_privilege('buildtrail_user', 'public.lesson_progress', 'update'),
    'learners cannot bypass RPC on progress update';
  assert not has_table_privilege('buildtrail_user', 'public.lesson_progress', 'delete'),
    'learners cannot bypass RPC on progress deletion';
  assert not has_table_privilege('buildtrail_user', 'private.mutation_receipts', 'select'),
    'receipts remain private';
  assert not has_table_privilege('buildtrail_user', 'private.security_counters', 'select'),
    'rate budgets remain private';
  assert not has_function_privilege('buildtrail_user',
    'private.consume_study_token(uuid,text,timestamptz)', 'execute'),
    'learner cannot bypass or refill counters';
  assert not has_function_privilege('buildtrail_user',
    'private.valid_start_lesson_command(jsonb)', 'execute'),
    'validation helper is private';
end
$$;
set local role buildtrail_user;
do $$
begin
  assert (select count(*) from public.lesson_progress) = 0,
    'missing provider resolver denies private progress';
  begin
    update public.lesson_progress set revision = 2;
    raise exception 'direct learner progress write accepted';
  exception when insufficient_privilege then
    null;
  end;
end
$$;
reset role;
-- Test token arithmetic with explicit trusted timestamps under the required
-- quota lock; no wall-clock sleeps are needed to prove burst/refill boundaries.
do $$
declare
  actor constant uuid := '12000000-0000-4000-8000-000000000001';
  anchor constant timestamptz := '2026-01-01T00:00:00Z';
  action_name text;
  burst integer;
  refill_period interval;
  attempt integer;
  available numeric;
begin
  perform 1 from private.user_quotas where user_id = actor for update;
  foreach action_name in array array['study', 'request'] loop
    if action_name = 'study' then
      burst := 30;
      refill_period := interval '0.5 seconds';
    else
      burst := 60;
      refill_period := interval '0.25 seconds';
    end if;
    for attempt in 1..burst loop
      assert private.consume_study_token(actor, action_name, anchor) = 0,
        'every token in the documented initial burst is available';
    end loop;
    assert private.consume_study_token(actor, action_name, anchor) = 1,
      'the request after the burst is rejected with a bounded retry delay';
    select tokens into available from private.security_counters
    where user_id = actor and action = action_name;
    assert available = 0, 'rejection cannot consume a negative token';
    assert private.consume_study_token(actor, action_name,
      anchor + refill_period - interval '1 microsecond') = 1,
      'a partial token cannot authorize a request';
    assert private.consume_study_token(actor, action_name,
      anchor + refill_period) = 0,
      'the exact 120/minute or 240/minute refill boundary authorizes one request';
    select tokens into available from private.security_counters
    where user_id = actor and action = action_name;
    assert available = 0, 'boundary request consumes exactly the refilled token';
    assert private.consume_study_token(actor, action_name,
      anchor + interval '1 hour') = 0, 'idle bucket can resume';
    select tokens into available from private.security_counters
    where user_id = actor and action = action_name;
    assert available = burst - 1, 'refill saturates at burst capacity';
  end loop;
  assert (select count(*) from private.security_counters where user_id = actor) = 2,
    'study and request budgets remain separately bounded to two account rows';
end
$$;
-- A provider-neutral test adapter exists only inside this rolled-back transaction.
-- Ordinary calls still run with the restricted production role and real RPC SQL.
create or replace function private.current_app_user_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select nullif(current_setting('buildtrail_test.actor', true), '')::uuid;
$$;
insert into private.app_users(id)
values ('12000000-0000-4000-8000-000000000002');
select set_config('buildtrail_test.actor', '12000000-0000-4000-8000-000000000002', true);
set local role buildtrail_user;
do $$
declare
  command jsonb := jsonb_build_object(
    'schemaVersion', 1,
    'mutationId', '12000000-0000-4000-8000-000000000010',
    'courseId', 'c1000000-0000-4000-8000-000000000001',
    'expectedWorkspaceEpoch', '0',
    'versionId', 'd1000000-0000-4000-8000-000000000001',
    'lessonId', 'e1000000-0000-4000-8000-000000000001'
  );
  started jsonb;
  replayed jsonb;
  mismatch jsonb;
begin
  assert (select count(*) from public.lesson_progress) = 0,
    'test adapter preserves cross-user progress isolation';
  started := public.start_lesson(command);
  assert started -> 'ok' = 'true'::jsonb, 'vanilla PostgreSQL can start a lesson';
  assert started -> 'replayed' = 'false'::jsonb, 'first start is a fresh mutation';
  assert started #>> '{data,workspaceEpoch}' = '0', 'first workspace epoch is zero';
  assert started #>> '{data,workspaceRevision}' = '1', 'first study transaction advances workspace';
  assert started #>> '{data,revision}' = '1', 'first progress revision is one';
  assert started #>> '{data,status}' = 'in_progress', 'start creates in-progress state';
  assert (select count(*) from public.lesson_progress) = 1,
    'restricted caller can read its own started progress';
  assert exists (
    select 1 from public.lesson_progress
    where user_id = '12000000-0000-4000-8000-000000000002'
      and status = 'in_progress'
  ), 'RPC resolves the provider-neutral application identity';
  replayed := public.start_lesson(command);
  assert replayed -> 'ok' = 'true'::jsonb and replayed -> 'replayed' = 'true'::jsonb,
    'native PostgreSQL hashing identifies an exact replay';
  assert replayed -> 'data' = started -> 'data', 'replay returns original acknowledgement';
  mismatch := public.start_lesson(command || jsonb_build_object(
    'sectionId', 'a1000000-0000-4000-8000-000000000001'
  ));
  assert mismatch -> 'ok' = 'false'::jsonb
    and mismatch #>> '{error,code}' = 'IDEMPOTENCY_MISMATCH',
    'same mutation ID cannot represent another payload';
end
$$;
reset role;
do $$
begin
  assert to_regnamespace('auth') is null, 'executed RPC requires no provider schema';
  assert exists (
    select 1 from private.mutation_receipts
    where user_id = '12000000-0000-4000-8000-000000000002'
      and request_hash ~ '^[0-9a-f]{64}$'
      and operation = 'start_lesson'
  ), 'receipt stores portable SHA-256 hash';
  assert (select count(*) from private.mutation_receipts
    where user_id = '12000000-0000-4000-8000-000000000002') = 1,
    'replay and mismatch create no duplicate receipt';
  assert exists (
    select 1 from private.user_quotas
    where user_id = '12000000-0000-4000-8000-000000000002'
      and enrollment_count = 1 and study_record_count = 1
  ), 'real RPC charges one enrollment and study record';
  assert exists (
    select 1 from public.enrollments
    where user_id = '12000000-0000-4000-8000-000000000002'
      and workspace_revision = 1
  ), 'replay and mismatch leave authoritative revision unchanged';
end
$$;
delete from private.app_users
where id = '12000000-0000-4000-8000-000000000002';
delete from private.app_users
where id = '12000000-0000-4000-8000-000000000001';
do $$
begin
  assert not exists(select 1 from public.lesson_progress),
    'application account removal cascades progress';
end
$$;
rollback;
