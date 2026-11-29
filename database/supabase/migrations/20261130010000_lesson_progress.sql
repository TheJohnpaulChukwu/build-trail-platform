-- Generated from database/migrations/core/20261130010000_lesson_progress.sql; edit the source and run npm run db:prepare.
create table public.lesson_progress (
  user_id uuid not null,
  course_id uuid not null,
  lesson_id uuid not null,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  completed_at timestamptz,
  completed_version_id uuid,
  needs_review boolean not null default false,
  revision bigint not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id, lesson_id),
  constraint lesson_progress_completion_consistent check (
    (status = 'completed' and completed_at is not null and completed_version_id is not null)
    or (status <> 'completed' and completed_at is null and completed_version_id is null)
  ),
  foreign key (user_id, course_id)
    references public.enrollments(user_id, course_id) on delete cascade,
  foreign key (course_id, lesson_id)
    references public.lesson_identities(course_id, lesson_id) on delete restrict,
  foreign key (course_id, completed_version_id, lesson_id)
    references public.lesson_versions(course_id, version_id, lesson_id) on delete restrict
);
