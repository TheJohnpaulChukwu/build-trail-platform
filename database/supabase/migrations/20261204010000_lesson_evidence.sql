-- Generated from database/migrations/core/20261204010000_lesson_evidence.sql; edit the source and run npm run db:prepare.
create table public.lesson_evidence (
  user_id uuid not null,
  course_id uuid not null,
  lesson_id uuid not null,
  body text not null check (char_length(body) <= 50000 and octet_length(body) <= 200000),
  revision bigint not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id, lesson_id),
  foreign key (user_id, course_id)
    references public.enrollments(user_id, course_id) on delete cascade,
  foreign key (course_id, lesson_id)
    references public.lesson_identities(course_id, lesson_id) on delete restrict
);
