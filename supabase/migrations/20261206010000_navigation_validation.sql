-- Generated from database/migrations/core/20261206010000_navigation_validation.sql; edit the source and run npm run db:prepare.
create function private.valid_navigation_command(operation text, command jsonb)
  returns boolean
  language plpgsql
  immutable
  set search_path = ''
  as $$
declare
  revision_text text;
  item jsonb;
  base_command jsonb;
begin
  if command is null or jsonb_typeof(command) <> 'object'
    or octet_length(command::text) > 4096
  then
    return false;
  end if;
  if operation = 'touch_resume' then
    if not command ? 'sectionId' then
      return false;
    end if;
    -- Resume requires explicit null to clear a section; start_lesson uses omission.
    base_command := case when command -> 'sectionId' = 'null'::jsonb
      then command - 'sectionId' else command end;
  elsif operation = 'save_navigation' then
    if command ?| array['lessonId', 'sectionId']
      or not command ?& array['expandedMilestoneIds', 'expectedNavigationRevision']
      or jsonb_typeof(command -> 'expandedMilestoneIds') <> 'array'
      or jsonb_typeof(command -> 'expectedNavigationRevision') <> 'string'
    then
      return false;
    end if;
    if jsonb_array_length(command -> 'expandedMilestoneIds') > 50 then
      return false;
    end if;
    for item in select value from jsonb_array_elements(command -> 'expandedMilestoneIds') loop
      if jsonb_typeof(item) <> 'string'
        or item #>> '{}' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then
        return false;
      end if;
    end loop;
    if (select count(*) <> count(distinct value)
      from jsonb_array_elements(command -> 'expandedMilestoneIds'))
    then
      return false;
    end if;
    revision_text := command ->> 'expectedNavigationRevision';
    if revision_text !~ '^(0|[1-9][0-9]*)$' or char_length(revision_text) > 19 then
      return false;
    end if;
    if revision_text::numeric > 9223372036854775807 then
      return false;
    end if;
    base_command := (command - 'expandedMilestoneIds' - 'expectedNavigationRevision')
      || jsonb_build_object('lessonId', '00000000-0000-0000-0000-000000000000');
  else
    return false;
  end if;
  return private.valid_start_lesson_command(base_command);
end
$$;
