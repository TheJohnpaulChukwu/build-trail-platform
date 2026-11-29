create index enrollments_resume_index
  on public.enrollments (course_id, pinned_version_id, last_lesson_id, last_section_id, last_section_kind);
