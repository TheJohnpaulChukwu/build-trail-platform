-- Generated from database/migrations/core/20261128010060_lesson_versions_read_policy.sql; edit the source and run npm run db:prepare.
create policy content_read on public.lesson_versions
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_version(version_id));
