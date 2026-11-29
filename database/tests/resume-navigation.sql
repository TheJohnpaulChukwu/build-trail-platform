begin;
-- CONTENT_FIXTURE
set constraints all immediate;
insert into private.app_users(id) values ('15000000-0000-4000-8000-000000000001');
create or replace function private.current_app_user_id()
  returns uuid language sql stable security definer set search_path = '' as $$
  select nullif(current_setting('buildtrail_test.actor', true), '')::uuid;
$$;
set local role buildtrail_user;
do $$ begin
  assert public.touch_resume('{}') #>> '{error,code}' = 'UNAUTHENTICATED';
  assert public.save_navigation('{}') #>> '{error,code}' = 'UNAUTHENTICATED';
end $$;
select set_config('buildtrail_test.actor', '15000000-0000-4000-8000-000000000001', true);
do $$
declare
  base jsonb := jsonb_build_object('schemaVersion',1,'mutationId',gen_random_uuid(),
    'courseId','c1000000-0000-4000-8000-000000000001',
    'versionId','d1000000-0000-4000-8000-000000000001','expectedWorkspaceEpoch','0');
  resume_command jsonb := base || jsonb_build_object('lessonId','e1000000-0000-4000-8000-000000000001','sectionId',null);
  navigation_command jsonb := base || jsonb_build_object('mutationId',gen_random_uuid(),
    'expandedMilestoneIds',jsonb_build_array('f1000000-0000-4000-8000-000000000001'),'expectedNavigationRevision','0');
  saved jsonb;
  resumed jsonb;
begin
  resumed := public.touch_resume(resume_command);
  assert resumed -> 'ok' = 'true', 'resume saves on vanilla PostgreSQL';
  assert resumed #>> '{data,workspaceRevision}' = '1';
  assert resumed #>> '{data,navigationRevision}' = '0';
  assert public.touch_resume(resume_command) -> 'data' = resumed -> 'data', 'retry preserves activity';
  saved := public.save_navigation(navigation_command);
  assert saved -> 'ok' = 'true', 'navigation saves on vanilla PostgreSQL';
  assert saved #>> '{data,navigationRevision}' = '1';
  assert saved #>> '{data,workspaceRevision}' = '2';
  assert saved #>> '{data,lastActivityAt}' = resumed #>> '{data,lastActivityAt}', 'navigation preserves resume activity';
  assert public.save_navigation(navigation_command || jsonb_build_object('mutationId',gen_random_uuid())) #>> '{error,code}' = 'CONFLICT';
  assert public.save_navigation(navigation_command || jsonb_build_object('mutationId',gen_random_uuid(),'expectedNavigationRevision','1')) -> 'data' = saved -> 'data', 'no-op preserves workspace';
end $$;
reset role;
do $$ begin
  assert to_regnamespace('auth') is null;
  assert not exists(select 1 from public.lesson_progress), 'resume does not start progress';
  assert (select enrollment_count=1 and study_record_count=0 and text_bytes=0 from private.user_quotas where user_id='15000000-0000-4000-8000-000000000001');
  assert not has_function_privilege('buildtrail_user','private.edit_navigation(text,jsonb)','execute');
end $$;
rollback;
