-- Generated from database/migrations/core/20261128010013_item_identities.sql; edit the source and run npm run db:prepare.
create table public.item_identities (
  course_id uuid not null,
  lesson_id uuid not null,
  item_id uuid not null,
  kind text not null check (kind in ('section', 'checklist', 'reflection')),
  primary key (course_id, lesson_id, item_id),
  unique (course_id, lesson_id, item_id, kind),
  foreign key (course_id, lesson_id)
    references public.lesson_identities(course_id, lesson_id) on delete restrict
);
