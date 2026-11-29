begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select no_plan();
select has_table(
  'public',
    'enrollments',
    'learner workspaces exist'
);
\ir fixtures/content.inc
set constraints all immediate;
insert into private.supabase_auth_config(singleton,issuer)
values(true,'http://127.0.0.1:54321/auth/v1')
on conflict(singleton)
do update set issuer = excluded.issuer;
insert into auth.users(id,email)
values
  ('a9100000-0000-4000-8000-000000000001',
    'enrollment-a@example.test'),
  ('a9100000-0000-4000-8000-000000000002',
    'enrollment-b@example.test'),
  ('a9100000-0000-4000-8000-000000000003',
    'enrollment-owner@example.test');
insert into private.platform_owner(id,user_id)
select 1, user_id
from private.auth_identities
where subject = 'a9100000-0000-4000-8000-000000000003';
insert into public.enrollments(user_id,course_id,pinned_version_id)
select user_id, 'c1000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001'
from private.auth_identities
    where subject in (
  'a9100000-0000-4000-8000-000000000001',
    'a9100000-0000-4000-8000-000000000002');
select ok(
  (select bool_and(user_id<>subject::uuid) from private.auth_identities
    where subject like 'a9100000-%'),
  'enrollments belong to independent application identities'
);
select set_config('test.enrollment_a',(select user_id::text from private.auth_identities
    where subject='a9100000-0000-4000-8000-000000000001'),true);
select set_config('test.enrollment_b',(select user_id::text from private.auth_identities
    where subject='a9100000-0000-4000-8000-000000000002'),true);

set local role authenticated;
select set_config('request.jwt.claims',
    '{"sub":"a9100000-0000-4000-8000-000000000001","iss":"http://127.0.0.1:54321/auth/v1"}',true);
select set_config('request.jwt.claim.sub',
    'a9100000-0000-4000-8000-000000000001',true);
select is(
  (select count(*)::integer from public.enrollments),1,
  'learner A reads only own workspace'
);
select is(
  (select user_id::text from public.enrollments),current_setting('test.enrollment_a'),
  'learner A cannot substitute learner B'
);
select throws_ok(
  $$
    insert into public.enrollments(
      user_id, course_id, pinned_version_id
    )
    values ('a9100000-0000-4000-8000-000000000001',
    'c1000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001')
  $$,
  '42501',null,
  'learner direct insert denied'
);
select throws_ok(
  $$
    update public.enrollments
    set workspace_revision = 1
  $$,
  '42501',null,
  'learner direct update denied'
);
select throws_ok(
  $$
    delete from public.enrollments
  $$,
  '42501',null,
  'learner direct delete denied'
);
select set_config('request.jwt.claims',
    '{"sub":"a9100000-0000-4000-8000-000000000002","iss":"http://127.0.0.1:54321/auth/v1"}',true);
select set_config('request.jwt.claim.sub',
    'a9100000-0000-4000-8000-000000000002',true);
select is(
  (select count(*)::integer from public.enrollments),1,
  'learner B reads own workspace'
);
select is(
  (select user_id::text from public.enrollments),current_setting('test.enrollment_b'),
  'learner B cannot substitute learner A'
);
select set_config('request.jwt.claims',
    '{"sub":"a9100000-0000-4000-8000-000000000003","iss":"http://127.0.0.1:54321/auth/v1"}',true);
select set_config('request.jwt.claim.sub',
    'a9100000-0000-4000-8000-000000000003',true);
select is(
  (select count(*)::integer from public.enrollments),0,
  'owner cannot inspect learner work'
);
reset role;

update public.courses
set visibility = 'withdrawn'
where id = 'c1000000-0000-4000-8000-000000000001';

set local role authenticated;
select set_config('request.jwt.claims',
    '{"sub":"a9100000-0000-4000-8000-000000000001","iss":"http://127.0.0.1:54321/auth/v1"}',true);
select set_config('request.jwt.claim.sub',
    'a9100000-0000-4000-8000-000000000001',true);
select is(
  (select count(*)::integer from public.enrollments),1,
  'withdrawal retains self workspace read'
);
reset role;

update public.profiles
set account_state = 'deleting'
where user_id = (select user_id from private.auth_identities
    where subject='a9100000-0000-4000-8000-000000000001');

set local role authenticated;
select is(
  (select count(*)::integer from public.enrollments),0,
  'deleting account cannot read workspace'
);
reset role;

update public.profiles
set account_state = 'active'
where user_id = (select user_id from private.auth_identities
    where subject='a9100000-0000-4000-8000-000000000001');
delete from auth.users
where id = 'a9100000-0000-4000-8000-000000000001';
select is(
  (select count(*)::integer from public.enrollments),2,
  'provider deletion retains application workspaces'
);

set local role authenticated;
select is(
  (select count(*)::integer from public.enrollments),0,
  'unlinked token cannot read retained workspace'
);
reset role;

set local role anon;
select throws_ok(
  $$
    select * from public.enrollments
  $$,
  '42501',null,
  'anonymous workspace reads denied'
);
select throws_ok(
  $$
    insert into public.enrollments(
      user_id, course_id, pinned_version_id
    )
    values ('a9100000-0000-4000-8000-000000000001',
    'c1000000-0000-4000-8000-000000000001',
    'd1000000-0000-4000-8000-000000000001')
  $$,
  '42501',null,
  'anonymous inserts denied'
);
select throws_ok(
  $$
    update public.enrollments
    set workspace_revision = 1
  $$,
  '42501',null,
  'anonymous updates denied'
);
select throws_ok(
  $$
    delete from public.enrollments
  $$,
  '42501',null,
  'anonymous deletes denied'
);
reset role;

select * from finish();
rollback;
