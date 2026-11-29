create table public.lesson_identities (
  course_id uuid not null references public.courses(id) on delete restrict,
  lesson_id uuid not null,
  primary key (course_id, lesson_id)
);
