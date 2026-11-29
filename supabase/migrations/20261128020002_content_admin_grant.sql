-- Generated from database/migrations/providers/supabase/20261128020002_content_admin_grant.sql; edit the source and run npm run db:prepare.
grant all on
  public.courses,
  public.course_routes,
  public.course_versions,
  public.lesson_identities,
  public.item_identities,
  public.lesson_routes,
  public.milestone_versions,
  public.lesson_versions,
  public.item_versions,
  public.reference_versions,
  public.asset_versions,
  public.search_documents
to service_role;
