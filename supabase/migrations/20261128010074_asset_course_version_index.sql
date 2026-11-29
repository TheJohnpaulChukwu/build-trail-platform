-- Generated from database/migrations/core/20261128010074_asset_course_version_index.sql; edit the source and run npm run db:prepare.
create index asset_course_version_idx on public.asset_versions(course_id, version_id);
