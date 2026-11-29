-- Generated from database/migrations/core/20261201010000_progress_command_validation.sql; edit the source and run npm run db:prepare.
create function private.valid_progress_command(operation text, command jsonb)
  returns boolean
  language plpgsql
  immutable
  set search_path = ''
  as $$
declare
  revision_text text;
  base_command jsonb;
begin
  if command is null or jsonb_typeof(command) <> 'object'
    or octet_length(command::text) > 4096
    or command ? 'sectionId'
    or not command ? 'expectedRevision'
    or jsonb_typeof(command -> 'expectedRevision') <> 'string'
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
  if operation = 'set_lesson_status' then
    if not command ? 'status' or jsonb_typeof(command -> 'status') <> 'string'
      or command ->> 'status' not in ('not_started', 'in_progress', 'completed')
    then
      return false;
    end if;
    base_command := command - 'expectedRevision' - 'status';
  elsif operation = 'set_review_flag' then
    if command ? 'versionId' or not command ? 'needsReview'
      or jsonb_typeof(command -> 'needsReview') <> 'boolean'
    then
      return false;
    end if;
    -- Review flags address stable records; their edition comes from enrollment.
    base_command := (command - 'expectedRevision' - 'needsReview')
      || jsonb_build_object('versionId', '00000000-0000-0000-0000-000000000000');
  else
    return false;
  end if;
  return private.valid_start_lesson_command(base_command);
end
$$;
