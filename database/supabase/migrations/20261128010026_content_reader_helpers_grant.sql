-- Generated from database/migrations/core/20261128010026_content_reader_helpers_grant.sql; edit the source and run npm run db:prepare.
grant execute on function
  private.is_platform_owner(),
  private.can_read_course(uuid),
  private.can_read_version(uuid),
  private.can_read_lesson_identity(uuid, uuid),
  private.can_read_item_identity(uuid, uuid, uuid)
to buildtrail_reader, buildtrail_user;
