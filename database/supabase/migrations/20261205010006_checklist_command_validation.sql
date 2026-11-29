-- Generated from database/migrations/core/20261205010006_checklist_command_validation.sql; edit the source and run npm run db:prepare.
create function private.valid_set_checklist_command(command jsonb)
  returns boolean
  language plpgsql
  immutable
  set search_path = ''
  as $$
begin
  if command is null or jsonb_typeof(command) <> 'object'
    or not command ? 'itemId' or jsonb_typeof(command -> 'itemId') <> 'string'
    or (command ->> 'itemId') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  then
    return false;
  end if;
  if not command ? 'checked' or jsonb_typeof(command -> 'checked') <> 'boolean'
    or command ? 'needsReview'
  then
    return false;
  end if;
  return private.valid_progress_command('set_review_flag',
    (command - 'itemId' - 'checked') || jsonb_build_object('needsReview', false));
end
$$;
