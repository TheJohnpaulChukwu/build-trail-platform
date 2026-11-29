-- Generated from database/migrations/core/20261207010000_account_settings_validation.sql; edit the source and run npm run db:prepare.
create function private.valid_account_settings_command(operation text, command jsonb)
  returns boolean
  language plpgsql
  immutable
  set search_path = ''
  as $$
declare
  revision_text text;
  patch jsonb;
  allowed_fields text[];
begin
  if command is null or jsonb_typeof(command) <> 'object'
    or octet_length(command::text) > 4096
  then
    return false;
  end if;
  if not command ?& array['schemaVersion', 'mutationId']
    or command -> 'schemaVersion' <> '1'::jsonb
    or jsonb_typeof(command -> 'mutationId') <> 'string'
    or command ->> 'mutationId' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then
    return false;
  end if;
  if operation = 'save_preferences' then
    allowed_fields := array['schemaVersion', 'mutationId', 'expectedRevision', 'patch'];
    if not command ?& array['expectedRevision', 'patch']
      or jsonb_typeof(command -> 'expectedRevision') <> 'string'
      or jsonb_typeof(command -> 'patch') <> 'object'
    then
      return false;
    end if;
    revision_text := command ->> 'expectedRevision';
    if revision_text !~ '^(0|[1-9][0-9]*)$' or char_length(revision_text) > 19 then
      return false;
    end if;
    if revision_text::numeric > 9223372036854775807 then
      return false;
    end if;
    patch := command -> 'patch';
    if patch = '{}'::jsonb or exists (
      select 1 from jsonb_object_keys(patch) as field(key)
      where field.key <> all(array['theme', 'readingSize', 'readingFont', 'focus'])
    ) then
      return false;
    end if;
    if patch ? 'theme' and (jsonb_typeof(patch -> 'theme') <> 'string'
      or patch ->> 'theme' not in ('system', 'light', 'dark'))
    then
      return false;
    end if;
    if patch ? 'readingSize' and (jsonb_typeof(patch -> 'readingSize') <> 'string'
      or patch ->> 'readingSize' not in ('normal', 'large', 'extra_large'))
    then
      return false;
    end if;
    if patch ? 'readingFont' and (jsonb_typeof(patch -> 'readingFont') <> 'string'
      or patch ->> 'readingFont' not in ('mono', 'proportional'))
    then
      return false;
    end if;
    if patch ? 'focus' and jsonb_typeof(patch -> 'focus') <> 'boolean' then
      return false;
    end if;
  elsif operation = 'save_profile_name' then
    allowed_fields := array['schemaVersion', 'mutationId', 'displayName'];
    if not command ? 'displayName'
      or jsonb_typeof(command -> 'displayName') not in ('string', 'null')
      or char_length(command ->> 'displayName') > 100
    then
      return false;
    end if;
  else
    return false;
  end if;
  return not exists (
    select 1 from jsonb_object_keys(command) as field(key)
    where field.key <> all(allowed_fields)
  );
end
$$;
