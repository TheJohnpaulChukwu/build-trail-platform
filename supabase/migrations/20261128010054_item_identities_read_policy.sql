-- Generated from database/migrations/core/20261128010054_item_identities_read_policy.sql; edit the source and run npm run db:prepare.
create policy content_read on public.item_identities
  for select to buildtrail_reader, buildtrail_user
  using (private.can_read_item_identity(course_id, lesson_id, item_id));
