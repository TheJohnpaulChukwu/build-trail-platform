-- Generated from database/migrations/core/20261201010002_progress_helpers_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function
  private.valid_progress_command(text, jsonb),
  private.edit_lesson_progress(text, jsonb)
from public, buildtrail_reader, buildtrail_user;
