-- Generated from database/migrations/core/20261128010020_search_documents.sql; edit the source and run npm run db:prepare.
create table public.search_documents (
  version_id uuid not null,
  course_id uuid not null,
  document_id uuid not null,
  kind text not null check (kind in ('lesson', 'reference')),
  lesson_id uuid,
  reference_id uuid,
  section_id uuid,
  section_kind text not null default 'section' check (section_kind = 'section'),
  title text not null check (char_length(title) between 1 and 160),
  plain_text text not null check (octet_length(plain_text) <= 2097152),
  check (
    (kind = 'lesson'
      and lesson_id is not null
      and reference_id is null)
    or (kind = 'reference'
      and reference_id is not null
      and lesson_id is null
      and section_id is null)
  ),
  primary key (version_id, document_id),
  foreign key (course_id, version_id)
    references public.course_versions(course_id, id) on delete restrict,
  foreign key (course_id, version_id, lesson_id)
    references public.lesson_versions(course_id, version_id, lesson_id) on delete restrict,
  foreign key (course_id, version_id, reference_id)
    references public.reference_versions(course_id, version_id, reference_id) on delete restrict,
  foreign key (course_id, version_id, lesson_id, section_id, section_kind)
    references public.item_versions(course_id, version_id, lesson_id, item_id, kind) on delete restrict
);
