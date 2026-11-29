-- Generated from database/migrations/core/20261128010014_milestone_versions.sql; edit the source and run npm run db:prepare.
create table public.milestone_versions (
  version_id uuid not null,
  course_id uuid not null,
  milestone_id uuid not null,
  title text not null check (char_length(title) between 1 and 160),
  position integer not null check (position >= 0),
  primary key (version_id, milestone_id),
  unique (version_id, position),
  unique (course_id, version_id, milestone_id),
  foreign key (course_id, version_id)
    references public.course_versions(course_id, id) on delete restrict
);
