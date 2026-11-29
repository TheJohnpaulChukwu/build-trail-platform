grant execute on function
  private.is_platform_owner(),
  private.can_read_course(uuid),
  private.can_read_version(uuid),
  private.can_read_lesson_identity(uuid, uuid),
  private.can_read_item_identity(uuid, uuid, uuid)
to buildtrail_reader, buildtrail_user;
