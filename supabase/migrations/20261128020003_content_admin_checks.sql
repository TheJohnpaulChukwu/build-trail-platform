-- Generated from database/migrations/providers/supabase/20261128020003_content_admin_checks.sql; edit the source and run npm run db:prepare.
grant execute on function
  private.bounded_json(jsonb, integer, integer, integer),
  private.valid_string_array(jsonb, integer, integer),
  private.valid_ast_storage(jsonb, integer),
  private.valid_course_metadata(jsonb),
  private.valid_anchors(jsonb)
to service_role;
