begin;
create extension if not exists pgtap with schema extensions;
set search_path=public,extensions;
select no_plan();
select has_table('public','courses','course schema exists');
select has_table('public','course_versions','version schema exists');
\ir fixtures/content.inc
set constraints all immediate;
select throws_ok($$update public.courses set active_version_id='d1000000-0000-4000-8000-000000000002' where id='c1000000-0000-4000-8000-000000000001'$$,'23514',null,'active draft denied');
select throws_ok($$update public.courses set active_version_id='d1000000-0000-4000-8000-000000000003' where id='c1000000-0000-4000-8000-000000000001'$$,'23503',null,'cross-course active pointer denied');
select throws_ok($$update public.lesson_versions set title='mutated' where version_id='d1000000-0000-4000-8000-000000000001'$$,'23514',null,'published lesson immutable');
select throws_ok($$delete from public.reference_versions where version_id='d1000000-0000-4000-8000-000000000001'$$,'23514',null,'published references retained');
select throws_ok($$update public.course_versions set title='mutated' where id='d1000000-0000-4000-8000-000000000001'$$,'23514',null,'published metadata immutable');
select throws_ok($$update public.course_versions set state='draft' where id='d1000000-0000-4000-8000-000000000001'$$,'23514',null,'published state irreversible');
select throws_ok($$update public.item_identities set kind='reflection'$$,'23514',null,'stable kind cannot change');
select throws_ok($$update public.lesson_routes set lesson_id='e1000000-0000-4000-8000-000000000003' where slug='old-lesson-name'$$,'23514',null,'historical lesson slug cannot be recycled');
select throws_ok($$insert into public.course_routes(slug,course_id,is_canonical) values('former-fixture','c1000000-0000-4000-8000-000000000002',false)$$,'23505',null,'canonical and alias namespace shared');
select throws_ok($$update public.course_routes set course_id='c1000000-0000-4000-8000-000000000002' where slug='former-fixture'$$,'23514',null,'historical course slug cannot be recycled');
select throws_ok($$update public.lesson_versions set course_id='c1000000-0000-4000-8000-000000000002' where version_id='d1000000-0000-4000-8000-000000000002'$$,'23503',null,'lesson snapshot binds course and version');
select throws_ok($$update public.lesson_versions set canonical_ast='[]' where version_id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'AST root shape bounded');
select throws_ok($$update public.course_versions set prerequisites='{}' where id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'prerequisites string array required');

-- New aliases for an existing public lesson remain private until a snapshot publishes them.
update public.lesson_versions set slug='draft-renamed' where version_id='d1000000-0000-4000-8000-000000000002';
insert into public.lesson_routes(course_id,slug,lesson_id) values('c1000000-0000-4000-8000-000000000001','draft-renamed','e1000000-0000-4000-8000-000000000001');
select throws_ok($$update public.courses set slug='missing-canonical' where id='c1000000-0000-4000-8000-000000000001'$$,'23514',null,'course rename requires matching canonical registry');
select throws_ok($$update public.course_routes set is_canonical=false where slug='fixture-course'$$,'23514',null,'canonical route cannot disappear');
select throws_ok($$update public.milestone_versions set course_id='c1000000-0000-4000-8000-000000000002' where version_id='d1000000-0000-4000-8000-000000000002'$$,'23503',null,'milestone belongs to same course version');
select throws_ok($$update public.item_versions set lesson_id='e1000000-0000-4000-8000-000000000002' where version_id='d1000000-0000-4000-8000-000000000002'$$,'23503',null,'item snapshot binds lesson and course');
select throws_ok($$update public.item_versions set kind='reflection',anchor=null where version_id='d1000000-0000-4000-8000-000000000002'$$,'23503',null,'item snapshot cannot change stable kind');
select throws_ok($$update public.search_documents set section_kind='reflection' where version_id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'search section kind is fixed');
select throws_ok($$update public.search_documents set kind='reference',lesson_id=null,section_id=null,reference_id='b1000000-0000-4000-8000-000000000099' where version_id='d1000000-0000-4000-8000-000000000002'$$,'23503',null,'search references an existing same-version source');
select throws_ok($$update public.search_documents set lesson_id='e1000000-0000-4000-8000-000000000002',section_id=null where version_id='d1000000-0000-4000-8000-000000000002'$$,'23503',null,'search lesson is same-course snapshot');
select throws_ok($$update public.reference_versions set course_id='c1000000-0000-4000-8000-000000000002' where version_id='d1000000-0000-4000-8000-000000000002'$$,'23503',null,'reference binds course version');
select throws_ok($$update public.course_versions set version_label='2.0.0-preview' where id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'v1 version label excludes prerelease');
select throws_ok($$update public.course_versions set prerequisites=jsonb_build_array(repeat('a',301)) where id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'prerequisite length matches manifest');
select throws_ok(format('update public.course_versions set metadata=%L::jsonb where id=%L',value,'d1000000-0000-4000-8000-000000000002'),'23514',null,'invalid metadata rejected: '||value)
from (values ('[]'),('{"unknown":true}'),('{"tools":[]}'),('{"tools":{}}'),('{"tools":["  "]}'),('{"learningOutcomes":[1]}'),('{"learningOutcomes":[]}'),('{"estimatedHours":null}'),('{"estimatedHours":{"min":1}}'),('{"estimatedHours":{"min":2,"max":1}}'),('{"estimatedHours":{"min":0,"max":1}}'),('{"estimatedHours":{"min":1,"max":2001}}'),('{"estimatedHours":{"min":"1","max":2}}'),('{"estimatedHours":{"min":1,"max":2,"extra":true}}')) bad(value);
select lives_ok($$update public.course_versions set metadata='{"learningOutcomes":["Explain a counter"],"tools":["Python"],"estimatedHours":{"min":1,"max":2}}' where id='d1000000-0000-4000-8000-000000000002'$$,'valid optional metadata accepted');
select throws_ok(format('update public.asset_versions set storage_path=%L where version_id=%L',value,'d1000000-0000-4000-8000-000000000002'),'23514',null,'unsafe asset path rejected') from (values ('/absolute'),('a/../b'),('a/./b'),('a//b'),('a/'),(E'a/\nb')) bad(value);
select throws_ok($$update public.reference_versions set anchors='["duplicate","duplicate"]' where version_id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'reference anchors unique');
select throws_ok($$update public.item_versions set label=repeat('a',201) where version_id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'section label max200');
insert into public.course_versions(id,course_id,version_label,source_hash,manifest_hash,title,summary,language) values('d1000000-0000-4000-8000-000000000005','c1000000-0000-4000-8000-000000000001','9.0.0',repeat('a',64),repeat('b',64),'Invalid version','Invalid fixture','python');
update public.course_versions set state='invalid' where id='d1000000-0000-4000-8000-000000000005';
select throws_ok($$update public.course_versions set state='draft' where id='d1000000-0000-4000-8000-000000000005'$$,'23514',null,'invalid version is terminal');
delete from public.course_versions where id='d1000000-0000-4000-8000-000000000005';
update public.course_versions set state='ready' where id='d1000000-0000-4000-8000-000000000002';
select throws_ok(format('update public.%I set course_id=course_id where version_id=%L',table_name,'d1000000-0000-4000-8000-000000000002'),'23514',null,'ready child update denied: '||table_name) from unnest(array['milestone_versions','lesson_versions','item_versions','reference_versions','asset_versions','search_documents']) table_name;
select throws_ok(format('delete from public.%I where version_id=%L',table_name,'d1000000-0000-4000-8000-000000000002'),'23514',null,'ready child delete denied: '||table_name) from unnest(array['milestone_versions','lesson_versions','item_versions','reference_versions','asset_versions','search_documents']) table_name;
select throws_ok(format('insert into public.%I select * from public.%I where version_id=%L',table_name,table_name,'d1000000-0000-4000-8000-000000000002'),'23514',null,'ready child insert denied: '||table_name) from unnest(array['milestone_versions','lesson_versions','item_versions','reference_versions','asset_versions','search_documents']) table_name;
select throws_ok($$update public.course_versions set manifest_hash=repeat('c',64) where id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'ready manifest hash frozen');
select throws_ok($$delete from public.course_versions where id='d1000000-0000-4000-8000-000000000002'$$,'23514',null,'ready parent retained');

-- Scope visibility assertions to fixtures; locally imported courses may coexist.
set local role anon;
select is((select count(*)::integer from public.courses where id in ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002')),1,'visitor sees listed course');
select is((select count(*)::integer from public.course_versions where course_id in ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002')),2,'visitor sees retained published versions');
select is((select count(*)::integer from public.lesson_versions where course_id in ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002')),2,'visitor cannot read draft or withdrawn lessons');
select is((select count(*)::integer from public.lesson_routes where course_id in ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002')),2,'visitor cannot infer draft-only route');
select is((select count(*)::integer from public.asset_versions where course_id in ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002')),2,'visitor asset metadata matches readable snapshots');
select is((select count(*)::integer from public.search_documents where course_id in ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002')),2,'visitor search does not leak draft');
select throws_ok($$update public.courses set visibility='withdrawn'$$,'42501',null,'visitor direct write denied');
reset role;
-- Exercise owner authorization using provider mapping, not a user-controlled role claim.
insert into private.supabase_auth_config(singleton,issuer) values(true,'http://127.0.0.1:54321/auth/v1') on conflict(singleton) do update set issuer=excluded.issuer;
insert into auth.users(id,email) values('a9000000-0000-4000-8000-000000000001','content-owner@example.test');
insert into private.platform_owner(id,user_id) select 1,user_id from private.auth_identities where provider='supabase' and issuer='http://127.0.0.1:54321/auth/v1' and subject='a9000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"a9000000-0000-4000-8000-000000000001","iss":"http://127.0.0.1:54321/auth/v1"}',true);
select set_config('request.jwt.claim.sub','a9000000-0000-4000-8000-000000000001',true);
select is((select count(*)::integer from public.course_versions where course_id in ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002')),4,'mapped owner sees drafts and withdrawn');
select throws_ok($$update public.course_versions set title='forged'$$,'42501',null,'owner has no direct publication writes');
reset role;
update public.profiles set account_state='deleting' where user_id=(select user_id from private.platform_owner);
set local role authenticated;
select is((select count(*)::integer from public.course_versions where course_id in ('c1000000-0000-4000-8000-000000000001','c1000000-0000-4000-8000-000000000002')),2,'deleting owner loses preview capability');
reset role;
select * from finish();
rollback;
