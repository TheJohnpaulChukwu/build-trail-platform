begin;
do $$ begin
 assert to_regclass('public.courses') is not null, 'course schema required';
 assert to_regclass('public.search_documents') is not null, 'search schema required';
 assert to_regnamespace('auth') is null, 'content core must not depend on provider schema';
end $$;
-- Fixture is loaded by the runner inside this test transaction.
-- CONTENT_FIXTURE
set constraints all immediate;
set local role buildtrail_reader;
do $$ begin
 assert (select count(*) from public.courses)=1, 'public sees only listed published course';
 assert (select count(*) from public.course_versions)=2, 'public sees retained and active published versions';
 assert (select count(*) from public.lesson_versions)=2, 'public lesson snapshots filtered';
 assert (select count(*) from public.lesson_identities)=1, 'private draft identity does not leak';
 assert (select count(*) from public.lesson_routes)=2, 'private draft route does not leak';
 begin update public.courses set visibility='withdrawn'; raise exception 'public write accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
 begin update public.lesson_versions set title='Changed' where version_id='d1000000-0000-4000-8000-000000000001'; raise exception 'frozen lesson changed'; exception when check_violation then null; end;
 begin update public.course_versions set state='draft' where id='d1000000-0000-4000-8000-000000000001'; raise exception 'published state reversed'; exception when check_violation then null; end;
 begin update public.courses set active_version_id='d1000000-0000-4000-8000-000000000002' where id='c1000000-0000-4000-8000-000000000001'; raise exception 'active draft accepted'; exception when check_violation then null; end;
 begin update public.item_identities set kind='reflection'; raise exception 'identity kind reused'; exception when check_violation then null; end;
end $$;
rollback;
