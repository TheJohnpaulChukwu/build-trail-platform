-- Generated from database/migrations/core/20261128010003_string_array.sql; edit the source and run npm run db:prepare.
create function private.valid_string_array(document jsonb, max_items integer, max_chars integer)
  returns boolean
  language sql
  immutable strict
  set search_path = ''
  as $$
  select
    case when jsonb_typeof(document) <> 'array' then false
    else
      jsonb_array_length(document) <= max_items
      and not exists (
        select 1
        from jsonb_array_elements(document) e
        where jsonb_typeof(e) <> 'string'
          or char_length(e #>> '{}') > max_chars
          or (e #>> '{}') !~ '[^[:space:]]'
      )
    end;
$$;
