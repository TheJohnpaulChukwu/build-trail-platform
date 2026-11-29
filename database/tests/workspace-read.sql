begin;
-- CONTENT_FIXTURE
set constraints all immediate;
insert into private.app_users(id) values ('16000000-0000-4000-8000-000000000001');
create or replace function private.current_app_user_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select nullif(current_setting('buildtrail_test.actor', true), '')::uuid;
$$;
do $$ begin
  begin
    perform private.read_workspace('c1000000-0000-4000-8000-000000000001');
    raise exception 'Missing identity accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('buildtrail_test.actor','16000000-0000-4000-8000-000000000001',true);
do $$ declare result jsonb; begin
  result := private.read_workspace('c1000000-0000-4000-8000-000000000001');
  assert result->>'workspaceRevision' = '0';
  assert result->>'versionId' = 'd1000000-0000-4000-8000-000000000001';
  assert result->'lastLessonId' = 'null';
  assert not exists(select 1 from public.enrollments);
  assert not exists(select 1 from private.mutation_receipts);
  assert not has_function_privilege('buildtrail_user','private.read_workspace(uuid)','execute');
  assert not has_function_privilege('buildtrail_reader','private.read_workspace(uuid)','execute');
  begin
    perform private.read_workspace('c1000000-0000-4000-8000-000000000002');
    raise exception 'Hidden course accepted';
  exception when no_data_found then null;
  end;
end $$;
insert into public.enrollments(user_id,course_id,pinned_version_id,workspace_revision)
values ('16000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000001','d1000000-0000-4000-8000-000000000004',9223372036854775807);
update public.courses set visibility='withdrawn' where id='c1000000-0000-4000-8000-000000000001';
do $$ declare result jsonb; begin
  result := private.read_workspace('c1000000-0000-4000-8000-000000000001');
  assert result->>'versionId' = 'd1000000-0000-4000-8000-000000000004';
  assert result->'workspaceRevision' = '"9223372036854775807"';
end $$;
update public.profiles set account_state='deleting' where user_id='16000000-0000-4000-8000-000000000001';
do $$ begin
  begin
    perform private.read_workspace('c1000000-0000-4000-8000-000000000001');
    raise exception 'Inactive account accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
rollback;
