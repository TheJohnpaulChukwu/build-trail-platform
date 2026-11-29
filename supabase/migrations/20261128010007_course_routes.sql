-- Generated from database/migrations/core/20261128010007_course_routes.sql; edit the source and run npm run db:prepare.
create table public.course_routes (
  slug text not null check (char_length(slug) between 1 and 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  course_id uuid not null references public.courses(id) on delete restrict,
  is_canonical boolean not null default false,
  primary key (slug)
);
