-- Generated from database/migrations/core/20261128010012_lesson_identities.sql; edit the source and run npm run db:prepare.
create table public.lesson_identities (
  course_id uuid not null references public.courses(id) on delete restrict,
  lesson_id uuid not null,
  primary key (course_id, lesson_id)
);
