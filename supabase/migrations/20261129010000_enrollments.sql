-- Generated from database/migrations/core/20261129010000_enrollments.sql; edit the source and run npm run db:prepare.
create table public.enrollments (
  user_id uuid not null references private.app_users(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete restrict,
  pinned_version_id uuid not null,
  workspace_epoch bigint not null default 0 check (workspace_epoch >= 0),
  workspace_revision bigint not null default 0 check (workspace_revision >= 0),
  navigation_revision bigint not null default 0 check (navigation_revision >= 0),
  last_lesson_id uuid,
  last_section_id uuid,
  last_section_kind text not null default 'section' check (last_section_kind = 'section'),
  last_activity_at timestamptz,
  expanded_milestone_ids uuid[] not null default '{}',
  primary key (user_id, course_id),
  check (last_section_id is null or last_lesson_id is not null),
  foreign key (course_id, pinned_version_id)
    references public.course_versions(course_id, id) on delete restrict,
  -- Snapshot references also establish the matching stable lesson/item identities.
  foreign key (course_id, pinned_version_id, last_lesson_id)
    references public.lesson_versions(course_id, version_id, lesson_id) on delete restrict,
  foreign key (course_id, pinned_version_id, last_lesson_id, last_section_id, last_section_kind)
    references public.item_versions(course_id, version_id, lesson_id, item_id, kind) on delete restrict
);
