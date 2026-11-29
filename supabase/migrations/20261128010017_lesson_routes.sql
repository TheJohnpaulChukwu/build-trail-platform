-- Generated from database/migrations/core/20261128010017_lesson_routes.sql; edit the source and run npm run db:prepare.
create table public.lesson_routes (
  course_id uuid not null,
  slug text not null check (char_length(slug) between 1 and 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  lesson_id uuid not null,
  primary key (course_id, slug),
  foreign key (course_id, lesson_id)
    references public.lesson_identities(course_id, lesson_id) on delete restrict
);
