-- Generated from database/migrations/core/20261130010014_consume_study_token.sql; edit the source and run npm run db:prepare.
create function private.consume_study_token(actor uuid, bucket_action text, attempted_at timestamptz)
  returns integer
  language plpgsql
  security definer
  set search_path = ''
  as $$
declare
  burst integer;
  refill_per_second integer;
  bucket private.security_counters%rowtype;
  available numeric;
  retry_after integer := 0;
begin
  -- The caller holds the user's quota lock before touching either bounded bucket.
  if bucket_action = 'request' then
    burst := 60;
    refill_per_second := 4;
  elsif bucket_action = 'study' then
    burst := 30;
    refill_per_second := 2;
  else
    raise exception using errcode = '22023', message = 'Unknown study bucket';
  end if;
  insert into private.security_counters(user_id, action, tokens, updated_at)
  values (actor, bucket_action, burst, attempted_at)
  on conflict (user_id, action) do nothing;
  select * into strict bucket
  from private.security_counters
  where user_id = actor and action = bucket_action
  for update;
  available := least(
    burst,
    bucket.tokens + greatest(0, extract(epoch from attempted_at - bucket.updated_at)) * refill_per_second
  );
  if available >= 1 then
    available := available - 1;
  else
    retry_after := ceil((1 - available) / refill_per_second)::integer;
  end if;
  update private.security_counters
  set tokens = available, updated_at = greatest(attempted_at, bucket.updated_at)
  where user_id = actor and action = bucket_action;
  return retry_after;
end
$$;
