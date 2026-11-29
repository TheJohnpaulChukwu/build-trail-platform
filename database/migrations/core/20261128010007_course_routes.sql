create table public.course_routes (
  slug text not null check (char_length(slug) between 1 and 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  course_id uuid not null references public.courses(id) on delete restrict,
  is_canonical boolean not null default false,
  primary key (slug)
);
