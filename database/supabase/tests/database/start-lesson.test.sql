begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(12);
select has_function('public', 'start_lesson', array['jsonb'], 'lesson start has one strict command argument');
select ok(
  has_function_privilege('authenticated', 'public.start_lesson(jsonb)', 'execute'),
  'authenticated role can call the approved mutation boundary'
);
select ok(
  not has_function_privilege('anon', 'public.start_lesson(jsonb)', 'execute'),
  'anonymous role cannot call lesson start'
);
select ok(
  not has_function_privilege('authenticated', 'private.consume_study_token(uuid,text,timestamptz)', 'execute'),
  'authenticated role cannot refill or bypass rate budgets'
);
select ok(
  not has_function_privilege('anon', 'private.consume_study_token(uuid,text,timestamptz)', 'execute'),
  'anonymous role cannot invoke the rate helper'
);
select ok(
  not has_table_privilege('authenticated', 'private.mutation_receipts', 'select'),
  'receipt content is not directly readable'
);
select ok(
  not has_table_privilege('authenticated', 'private.security_counters', 'update'),
  'request budgets are not directly writable'
);
select ok(
  not has_table_privilege('authenticated', 'public.lesson_progress', 'insert'),
  'progress insert requires RPC'
);
select ok(
  not has_table_privilege('authenticated', 'public.lesson_progress', 'update'),
  'progress update requires RPC'
);
select ok(
  not has_table_privilege('authenticated', 'public.lesson_progress', 'delete'),
  'progress deletion requires RPC'
);
select ok(
  (select prosecdef from pg_proc where oid='public.start_lesson(jsonb)'::regprocedure),
  'approved boundary runs with explicitly controlled privileges'
);
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc where oid='public.start_lesson(jsonb)'::regprocedure),
  'approved boundary fixes an empty search path'
);
select * from finish();
rollback;
