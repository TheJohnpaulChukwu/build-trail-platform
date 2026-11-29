begin;
do $$
begin
  assert to_regclass('public.enrollments') is not null, 'enrollment schema required';
  assert to_regnamespace('auth') is null, 'enrollment core must not depend on provider schema';
end
$$;
-- CONTENT_FIXTURE
set constraints all immediate;
-- A section and reflection exist in a newer draft but not the retained pinned edition.
insert into public.item_identities(course_id, lesson_id, item_id, kind)
values
  ('c1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000004',
    'reflection'),
  ('c1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000005',
    'section');
insert into public.item_versions(version_id, course_id, lesson_id, item_id, kind, label, position, anchor)
values
  ('d1000000-0000-4000-8000-000000000002',
    'c1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000004',
    'reflection',
    'Reflect',1, null),
  ('d1000000-0000-4000-8000-000000000002',
    'c1000000-0000-4000-8000-000000000001',
    'e1000000-0000-4000-8000-000000000001',
    'a1000000-0000-4000-8000-000000000005',
    'section',
    'New section',2, 'new-section');
insert into private.app_users(id)
values
  ('11000000-0000-4000-8000-000000000001'),
  ('11000000-0000-4000-8000-000000000002');
insert into private.auth_identities(provider, issuer, subject, user_id)
values
  ('alternate',
    'https://identity.example.test',
    'provider-subject',
    '11000000-0000-4000-8000-000000000001');
insert into public.enrollments(user_id, course_id, pinned_version_id)
values
  ('11000000-0000-4000-8000-000000000001',
    'c1000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000004');
do $$
declare
  mutation text;
begin
  assert exists(select 1 from public.enrollments
    where workspace_epoch = 0
      and workspace_revision = 0
      and navigation_revision = 0
      and last_lesson_id is null
      and last_section_id is null
      and last_activity_at is null
      and expanded_milestone_ids = '{}'::uuid[]), 'new workspace starts empty';
  foreach mutation in array array[
    $q$
      insert into public.enrollments(
        user_id, course_id, pinned_version_id
      )
      values (
        '11000000-0000-4000-8000-000000000002',
        'c1000000-0000-4000-8000-000000000001',
        'd1000000-0000-4000-8000-000000000002')
    $q$,
    $q$
      insert into public.enrollments(
        user_id, course_id, pinned_version_id
      )
      values (
        '11000000-0000-4000-8000-000000000002',
        'c1000000-0000-4000-8000-000000000001',
        'd1000000-0000-4000-8000-000000000003')
    $q$,
    $q$
      insert into public.enrollments(
        user_id, course_id, pinned_version_id
      )
      values (
        '11000000-0000-4000-8000-000000000002',
        'c1000000-0000-4000-8000-000000000001', null)
    $q$,
    $q$
      update public.enrollments
      set pinned_version_id = 'd1000000-0000-4000-8000-000000000001'
    $q$,
    $q$
      update public.enrollments
      set user_id = '11000000-0000-4000-8000-000000000002'
    $q$,
    $q$
      update public.enrollments
      set course_id = 'c1000000-0000-4000-8000-000000000002'
    $q$,
    $q$
      insert into public.enrollments(
        user_id, course_id, pinned_version_id
      )
      values (
        '11000000-0000-4000-8000-000000000001',
        'c1000000-0000-4000-8000-000000000001',
        'd1000000-0000-4000-8000-000000000004')
    $q$,
    $q$
      update public.enrollments
      set workspace_epoch = -1
    $q$,
    $q$
      update public.enrollments
      set workspace_revision = -1
    $q$,
    $q$
      update public.enrollments
      set navigation_revision = -1
    $q$,
    $q$
      update public.enrollments
      set last_lesson_id = 'e1000000-0000-4000-8000-000000000003'
    $q$,
    $q$
      update public.enrollments
      set last_section_id = 'a1000000-0000-4000-8000-000000000001'
    $q$,
    $q$
      update public.enrollments
      set last_lesson_id = 'e1000000-0000-4000-8000-000000000001',
        last_section_id = 'a1000000-0000-4000-8000-000000000002'
    $q$,
    $q$
      update public.enrollments
      set last_lesson_id = 'e1000000-0000-4000-8000-000000000001',
        last_section_id = 'a1000000-0000-4000-8000-000000000004'
    $q$,
    $q$
      update public.enrollments
      set last_lesson_id = 'e1000000-0000-4000-8000-000000000001',
        last_section_id = 'a1000000-0000-4000-8000-000000000005'
    $q$,
    $q$
      update public.enrollments
      set last_section_kind = 'reflection'
    $q$,
    $q$
      update public.enrollments
      set expanded_milestone_ids = null
    $q$,
    $q$
      update public.enrollments
      set expanded_milestone_ids = array['f1000000-0000-4000-8000-000000000099'::uuid]
    $q$,
    $q$
      update public.enrollments
      set expanded_milestone_ids = array[null::uuid]
    $q$,
    $q$
      update public.enrollments
      set expanded_milestone_ids = array['f1000000-0000-4000-8000-000000000001'::uuid, 'f1000000-0000-4000-8000-000000000001'::uuid]
    $q$,
    $q$
      update public.enrollments
      set expanded_milestone_ids = array[['f1000000-0000-4000-8000-000000000001'::uuid]]
    $q$,
    $q$
      update public.enrollments
      set expanded_milestone_ids = array_fill('f1000000-0000-4000-8000-000000000001'::uuid, array[51])
    $q$,
    $q$
      delete from public.enrollments
    $q$
  ] loop
    begin
      execute mutation;
      raise exception 'invalid enrollment mutation accepted: %', mutation;
    exception when integrity_constraint_violation then
      null;
    end;
  end loop;
end
$$;
-- Exercise the milestone capacity independently of uniqueness and snapshot membership.
insert into public.milestone_versions(
  version_id, course_id, milestone_id, title, position
)
select
  'd1000000-0000-4000-8000-000000000002',
  'c1000000-0000-4000-8000-000000000001',
  ('f2000000-0000-4000-8000-' || lpad(number::text, 12, '0'))::uuid,
  'Boundary milestone',
  number
from generate_series(1, 51) number;
update public.course_versions
set state = 'ready'
where id = 'd1000000-0000-4000-8000-000000000002';
update public.course_versions
set state = 'published', published_at = now()
where id = 'd1000000-0000-4000-8000-000000000002';
insert into public.enrollments(
  user_id, course_id, pinned_version_id, expanded_milestone_ids
)
select
  '11000000-0000-4000-8000-000000000002',
  'c1000000-0000-4000-8000-000000000001',
  'd1000000-0000-4000-8000-000000000002',
  array_agg(milestone_id order by position)
from public.milestone_versions
where version_id = 'd1000000-0000-4000-8000-000000000002'
  and position between 1 and 50;
do $$
begin
  assert exists (
    select 1
    from public.enrollments
    where user_id = '11000000-0000-4000-8000-000000000002'
      and cardinality(expanded_milestone_ids) = 50
  ), '50 distinct pinned milestones accepted';
  begin
    update public.enrollments
    set expanded_milestone_ids = (
      select array_agg(milestone_id order by position)
      from public.milestone_versions
      where version_id = 'd1000000-0000-4000-8000-000000000002'
        and position between 1 and 51
    )
    where user_id = '11000000-0000-4000-8000-000000000002';
    raise exception '51 distinct pinned milestones accepted';
  exception when integrity_constraint_violation then
    null;
  end;
end
$$;
delete from private.app_users
where id = '11000000-0000-4000-8000-000000000002';

update public.enrollments set
  workspace_epoch = 9007199254740993,
  workspace_revision = 9007199254740993,
  navigation_revision = 9007199254740993,
  last_lesson_id = 'e1000000-0000-4000-8000-000000000001',
  last_section_id = 'a1000000-0000-4000-8000-000000000001',
  last_activity_at = now(),
  expanded_milestone_ids = array['f1000000-0000-4000-8000-000000000001'::uuid];
do $$
declare
  counter text;
begin
  foreach counter in array array['workspace_epoch',
    'workspace_revision',
    'navigation_revision'] loop
    begin
      execute format('update public.enrollments set %I=1', counter);
      raise exception 'revision moved backwards: %', counter;
    exception when integrity_constraint_violation then
      null;
    end;
  end loop;
  assert (
    select octet_length(to_jsonb(e)::text) <= 4096
    from public.enrollments e
  ), 'enrollment serialization bounded';
end
$$;
-- Move the course pointer to this retained edition, then away again.
update public.courses
set active_version_id = 'd1000000-0000-4000-8000-000000000004'
where id = 'c1000000-0000-4000-8000-000000000001';
update public.courses
set active_version_id = 'd1000000-0000-4000-8000-000000000001'
where id = 'c1000000-0000-4000-8000-000000000001';
delete from private.auth_identities
where subject = 'provider-subject';
do $$
begin
  assert exists (
    select 1
    from public.enrollments
    where pinned_version_id = 'd1000000-0000-4000-8000-000000000004'
  ), 'publication change and unlink retain workspace';
end
$$;
set local role buildtrail_user;
do $$
begin
  assert (select count(*) from public.enrollments)=0, 'unconfigured adapter cannot read learner work';
  begin
    insert into public.enrollments(
        user_id, course_id, pinned_version_id
      ) values (
        '11000000-0000-4000-8000-000000000002',
    'c1000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001');
    raise exception 'direct learner write accepted';
  exception when insufficient_privilege then
    null;
  end;
end
$$;
reset role;
delete from private.app_users
where id = '11000000-0000-4000-8000-000000000001';
do $$
begin
  assert not exists(select 1 from public.enrollments), 'application deletion cascades workspace';
end
$$;
rollback;
