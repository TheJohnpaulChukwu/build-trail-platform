begin;
insert into private.app_users(id) values ('16000000-0000-4000-8000-000000000001');
create or replace function private.current_app_user_id()
  returns uuid language sql stable security definer set search_path = '' as $$
  select nullif(current_setting('buildtrail_test.actor', true), '')::uuid;
$$;
set local role buildtrail_user;
do $$ begin
  assert public.save_preferences('{}') #>> '{error,code}' = 'UNAUTHENTICATED';
  assert public.save_profile_name('{}') #>> '{error,code}' = 'UNAUTHENTICATED';
end $$;
select set_config('buildtrail_test.actor', '16000000-0000-4000-8000-000000000001', true);
do $$
declare
  command jsonb := jsonb_build_object('schemaVersion',1,'mutationId',gen_random_uuid(),
    'expectedRevision','0','patch',jsonb_build_object('theme','dark'));
  name_command jsonb := jsonb_build_object('schemaVersion',1,'mutationId',gen_random_uuid(),'displayName',repeat('😀',100));
  saved jsonb;
  named jsonb;
begin
  saved := public.save_preferences(command);
  assert saved -> 'ok' = 'true', 'preferences save on vanilla PostgreSQL';
  assert saved #>> '{data,revision}' = '1';
  assert saved #>> '{data,theme}' = 'dark';
  assert saved #>> '{data,readingSize}' = 'normal';
  assert public.save_preferences(command) -> 'data' = saved -> 'data', 'replay original preferences';
  assert public.save_preferences(command || jsonb_build_object('mutationId',gen_random_uuid())) #>> '{error,code}' = 'CONFLICT';
  assert public.save_preferences(command || jsonb_build_object('mutationId',gen_random_uuid(),'expectedRevision','1')) -> 'data' = saved -> 'data', 'no-op preserves revision and timestamp';
  named := public.save_profile_name(name_command);
  assert named -> 'ok' = 'true', 'name saves on vanilla PostgreSQL';
  assert not (named -> 'data') ? 'displayName', 'acknowledgement excludes personal text';
  assert (select display_name = repeat('😀',100) from public.profiles), 'name counts code points';
  assert public.save_profile_name(name_command) -> 'data' = named -> 'data';
  assert public.save_profile_name(name_command || jsonb_build_object('displayName',null)) #>> '{error,code}' = 'IDEMPOTENCY_MISMATCH';
  assert public.save_profile_name(name_command || jsonb_build_object('mutationId',gen_random_uuid(),'displayName',null)) -> 'ok' = 'true';
  assert (select display_name is null from public.profiles), 'explicit clearing';
end $$;
reset role;
do $$ begin
  assert to_regnamespace('auth') is null;
  assert (select enrollment_count=0 and study_record_count=0 and text_bytes=0 from private.user_quotas where user_id='16000000-0000-4000-8000-000000000001');
  assert not has_function_privilege('buildtrail_user','private.edit_account_settings(text,jsonb)','execute');
  assert not exists(select 1 from private.mutation_receipts where result::text like '%😀%'), 'receipts exclude names';
end $$;
rollback;
