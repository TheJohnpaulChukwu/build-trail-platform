-- Generated from database/migrations/core/20261128010004_ast_shape.sql; edit the source and run npm run db:prepare.
-- Structural storage bounds only. Full node semantics and safe URL/content validation belong to the later parser.
create function private.valid_ast_storage(document jsonb, schema_version integer)
  returns boolean
  language plpgsql
  immutable strict
  set search_path = ''
  as $$
begin
  if jsonb_typeof(document) <> 'object' then
    return false;
  end if;
  return document ? 'schemaVersion'
    and document ? 'blocks'
    and document -> 'schemaVersion' = to_jsonb(schema_version)
    and jsonb_typeof(document -> 'blocks') = 'array'
    and (document - array['schemaVersion', 'blocks']) = '{}'::jsonb
    and private.bounded_json(document, 4194304, 32, 50000);
end
$$;
