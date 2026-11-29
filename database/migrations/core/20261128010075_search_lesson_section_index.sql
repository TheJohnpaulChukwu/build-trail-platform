create index search_lesson_section_idx on public.search_documents(course_id, version_id, lesson_id, section_id, section_kind);
