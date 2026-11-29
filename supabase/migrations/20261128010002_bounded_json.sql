-- Generated from database/migrations/core/20261128010002_bounded_json.sql; edit the source and run npm run db:prepare.
create function private.bounded_json(document jsonb, max_bytes integer, max_depth integer, max_nodes integer)
  returns boolean
  language sql
  immutable strict
  set search_path = ''
  as $$
  select case
    when octet_length(document::text) > max_bytes then false
    else (
      with recursive nodes(value, depth) as (
        select document, 0
        union all
        select child.value, n.depth + 1
        from nodes n
        cross join lateral (
          select e.value
          from jsonb_each(
            case when jsonb_typeof(n.value) = 'object' then n.value
              else '{}'::jsonb
            end
          ) e
          union all
          select a.value
          from jsonb_array_elements(
            case when jsonb_typeof(n.value) = 'array' then n.value
              else '[]'::jsonb
            end
          ) a
        ) child
        where n.depth <= max_depth
      )
      select count(*) <= max_nodes and max(depth) <= max_depth
      from nodes
    )
  end;
$$;
