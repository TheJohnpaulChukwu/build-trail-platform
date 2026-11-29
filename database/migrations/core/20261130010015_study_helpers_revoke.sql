revoke all on function
  private.study_failure(text, text, uuid, text, integer),
  private.valid_start_lesson_command(jsonb),
  private.consume_study_token(uuid, text, timestamptz)
from public, buildtrail_reader, buildtrail_user;
