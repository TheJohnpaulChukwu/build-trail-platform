-- Generated from database/migrations/core/20261128010016_item_versions.sql; edit the source and run npm run db:prepare.
create table public.item_versions (
  version_id uuid not null,
  course_id uuid not null,
  lesson_id uuid not null,
  item_id uuid not null,
  kind text not null check (kind in ('section', 'checklist', 'reflection')),
  label text not null check (label ~ '[^[:space:]]' and char_length(label) between 1 and case kind
  when 'section' then 200
  when 'checklist' then 500
  else
    2000
  end),
  position integer not null check (position >= 0),
  anchor text check (char_length(anchor) between 1 and 100 and anchor ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  check (kind <> 'section' or anchor is not null),
  primary key (version_id, lesson_id, item_id),
  unique (version_id, lesson_id, kind, position),
  unique (version_id, lesson_id, anchor),
  unique (course_id, version_id, lesson_id, item_id, kind),
  foreign key (course_id, version_id, lesson_id)
    references public.lesson_versions(course_id, version_id, lesson_id) on delete restrict,
  foreign key (course_id, lesson_id, item_id, kind)
    references public.item_identities(course_id, lesson_id, item_id, kind) on delete restrict
);
