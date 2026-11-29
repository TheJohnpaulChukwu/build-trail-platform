-- Generated from database/migrations/core/20261128010076_search_reference_index.sql; edit the source and run npm run db:prepare.
create index search_reference_idx on public.search_documents(course_id, version_id, reference_id);
