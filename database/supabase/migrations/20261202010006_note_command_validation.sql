-- Generated from database/migrations/core/20261202010006_note_command_validation.sql; edit the source and run npm run db:prepare.
create function private.valid_save_note_command(command jsonb)
  returns boolean
  language plpgsql
  immutable
  set search_path = ''
  as $$
begin
  if command is null or jsonb_typeof(command) <> 'object'
    or not command ? 'body' or jsonb_typeof(command -> 'body') <> 'string'
    or command ? 'needsReview'
  then
    return false;
  end if;
  if char_length(command ->> 'body') > 50000 or octet_length(command ->> 'body') > 200000 then
    return false;
  end if;
  -- Reuse the strict record envelope after removing the independently bounded text.
  return private.valid_progress_command('set_review_flag',
    (command - 'body') || jsonb_build_object('needsReview', false));
end
$$;
