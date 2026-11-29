-- Generated from database/migrations/core/20261205010000_checklist_answers.sql; edit the source and run npm run db:prepare.
create table public.checklist_answers (
  user_id uuid not null,
  course_id uuid not null,
  lesson_id uuid not null,
  item_id uuid not null,
  kind text not null default 'checklist' check (kind = 'checklist'),
  checked boolean not null,
  revision bigint not null default 1 check (revision >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, course_id, lesson_id, item_id),
  foreign key (user_id, course_id)
    references public.enrollments(user_id, course_id) on delete cascade,
  foreign key (course_id, lesson_id, item_id, kind)
    references public.item_identities(course_id, lesson_id, item_id, kind) on delete restrict
);
