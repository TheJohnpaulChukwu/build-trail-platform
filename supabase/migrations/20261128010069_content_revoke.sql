-- Generated from database/migrations/core/20261128010069_content_revoke.sql; edit the source and run npm run db:prepare.
revoke all on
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
from public, buildtrail_reader, buildtrail_user;
