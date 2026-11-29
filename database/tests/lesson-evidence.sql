begin;
-- CONTENT_FIXTURE
set constraints all immediate;
insert into private.app_users(id) values ('14000000-0000-4000-8000-000000000001');
create or replace function private.current_app_user_id()
  returns uuid language sql stable security definer set search_path = '' as $$
  select nullif(current_setting('buildtrail_test.actor', true), '')::uuid;
$$;
set local role buildtrail_user;
do $$
begin
  assert public.save_evidence('{}') #>> '{error,code}' = 'UNAUTHENTICATED', 'unconfigured identity denies writes';
end
$$;
select set_config('buildtrail_test.actor', '14000000-0000-4000-8000-000000000001', true);
do $$
declare
  command jsonb := jsonb_build_object(
    'schemaVersion', 1, 'mutationId', gen_random_uuid(),
    'courseId', 'c1000000-0000-4000-8000-000000000001',
    'lessonId', 'e1000000-0000-4000-8000-000000000001',
    'expectedWorkspaceEpoch', '0', 'expectedRevision', '0', 'body', 'é😀'
  );
  saved jsonb;
  replayed jsonb;
begin
  saved := public.save_evidence(command);
  assert saved -> 'ok' = 'true', 'vanilla PostgreSQL saves a evidence';
  assert saved #>> '{data,revision}' = '1', 'first evidence revision';
  assert not (saved -> 'data') ? 'body', 'acknowledgement excludes private text';
  assert (select body = 'é😀' from public.lesson_evidence), 'exact text is readable by its owner';
  replayed := public.save_evidence(command);
  assert replayed -> 'replayed' = 'true' and replayed -> 'data' = saved -> 'data', 'replay has original metadata';
  assert public.save_evidence(command || jsonb_build_object('mutationId',gen_random_uuid(), 'body','stale'))
    #>> '{error,code}' = 'CONFLICT', 'stale record CAS denies overwrite';
  saved := public.save_evidence(command || jsonb_build_object('mutationId',gen_random_uuid(), 'expectedRevision','1', 'body',''));
  assert saved #>> '{data,revision}' = '2', 'clearing advances revision';
  assert (select body = '' from public.lesson_evidence), 'empty text persists rather than deleting';
end
$$;
reset role;
do $$
begin
  assert to_regnamespace('auth') is null, 'evidence require no provider schema';
  assert (select text_bytes = 0 and study_record_count = 1 and enrollment_count = 1
    from private.user_quotas where user_id='14000000-0000-4000-8000-000000000001'), 'clearing releases bytes, not record usage';
  assert not has_table_privilege('buildtrail_user','public.lesson_evidence','insert'), 'direct evidence insertion denied';
  assert not has_table_privilege('buildtrail_user','public.lesson_evidence','update'), 'direct evidence edit denied';
  assert not has_table_privilege('buildtrail_user','public.lesson_evidence','delete'), 'direct evidence deletion denied';
  assert not has_function_privilege('buildtrail_user','private.valid_save_note_command(jsonb)','execute'), 'validator stays private';
  begin
    update public.lesson_evidence set body=repeat('a',50001);
    raise exception 'oversized evidence accepted';
  exception when check_violation then null;
  end;
  begin
    update public.lesson_evidence set lesson_id='e1000000-0000-4000-8000-000000000002';
    raise exception 'cross-course evidence accepted';
  exception when foreign_key_violation then null;
  end;
end
$$;
-- Simulate inconsistent trusted maintenance to prove quota subtraction fails closed.
update public.lesson_evidence set body='abc';
set local role buildtrail_user;
do $$
begin
  assert public.save_evidence(jsonb_build_object(
    'schemaVersion',1,'mutationId',gen_random_uuid(),
    'courseId','c1000000-0000-4000-8000-000000000001',
    'lessonId','e1000000-0000-4000-8000-000000000001',
    'expectedWorkspaceEpoch','0','expectedRevision','2','body',''
  )) #>> '{error,code}' = 'RETRYABLE_FAILURE', 'accounting underflow cannot wrap or partially clear';
  assert (select body='abc' from public.lesson_evidence), 'underflow leaves text unchanged';
end
$$;
reset role;
delete from private.app_users where id='14000000-0000-4000-8000-000000000001';
do $$
begin
  assert not exists(select 1 from public.lesson_evidence), 'application account deletion cascades evidence';
end
$$;
rollback;
