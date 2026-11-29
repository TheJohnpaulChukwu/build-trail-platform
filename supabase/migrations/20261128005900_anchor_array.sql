-- Generated from database/migrations/core/20261128005900_anchor_array.sql; edit the source and run npm run db:prepare.
create function private.valid_anchors(document jsonb)
  returns boolean
  language plpgsql
  immutable strict
  set search_path = ''
  as $$
begin
  if jsonb_typeof(document) <> 'array' then
    return false;
  end if;
  return not exists (
    select 1
    from jsonb_array_elements_text(document) a
    where a !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  )
    and (
      select
        count(*) = count(distinct a)
      from jsonb_array_elements_text(document) a
    );
end
$$;
