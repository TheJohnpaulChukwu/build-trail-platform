-- Generated from database/migrations/core/20261130010013_start_command_validation.sql; edit the source and run npm run db:prepare.
create function private.valid_start_lesson_command(command jsonb)
  returns boolean
  language plpgsql
  immutable
  set search_path = ''
  as $$
declare
  field_name text;
  epoch_text text;
begin
  if command is null or jsonb_typeof(command) <> 'object'
    or octet_length(command::text) > 4096
  then
    return false;
  end if;
  if not command ?& array[
    'schemaVersion', 'mutationId', 'courseId', 'expectedWorkspaceEpoch', 'versionId', 'lessonId'
  ] or exists (
    select 1 from jsonb_object_keys(command) as field(key)
    where field.key <> all(array[
      'schemaVersion', 'mutationId', 'courseId', 'expectedWorkspaceEpoch',
      'versionId', 'lessonId', 'sectionId'
    ])
  ) then
    return false;
  end if;
  if jsonb_typeof(command -> 'schemaVersion') <> 'number'
    or command -> 'schemaVersion' <> '1'::jsonb
  then
    return false;
  end if;
  foreach field_name in array array['mutationId', 'courseId', 'versionId', 'lessonId'] loop
    if jsonb_typeof(command -> field_name) <> 'string'
      or command ->> field_name !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then
      return false;
    end if;
  end loop;
  if command ? 'sectionId' then
    if jsonb_typeof(command -> 'sectionId') <> 'string'
      or command ->> 'sectionId' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then
      return false;
    end if;
  end if;
  if jsonb_typeof(command -> 'expectedWorkspaceEpoch') <> 'string' then
    return false;
  end if;
  epoch_text := command ->> 'expectedWorkspaceEpoch';
  if epoch_text !~ '^(0|[1-9][0-9]*)$' or char_length(epoch_text) > 19 then
    return false;
  end if;
  return epoch_text::numeric <= 9223372036854775807;
end
$$;
