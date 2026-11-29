-- Generated from database/migrations/core/20261128010075_search_lesson_section_index.sql; edit the source and run npm run db:prepare.
create index search_lesson_section_idx on public.search_documents(course_id, version_id, lesson_id, section_id, section_kind);
