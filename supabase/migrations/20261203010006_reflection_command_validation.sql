-- Generated from database/migrations/core/20261203010006_reflection_command_validation.sql; edit the source and run npm run db:prepare.
create function private.valid_save_reflection_command(command jsonb)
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
  return private.valid_save_note_command(command - 'itemId');
end
$$;
