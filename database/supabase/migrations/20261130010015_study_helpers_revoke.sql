-- Generated from database/migrations/core/20261130010015_study_helpers_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function
  private.study_failure(text, text, uuid, text, integer),
  private.valid_start_lesson_command(jsonb),
  private.consume_study_token(uuid, text, timestamptz)
from public, buildtrail_reader, buildtrail_user;
