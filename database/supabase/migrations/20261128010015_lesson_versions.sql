-- Generated from database/migrations/core/20261128010015_lesson_versions.sql; edit the source and run npm run db:prepare.
create table public.lesson_versions (
  version_id uuid not null,
  course_id uuid not null,
  lesson_id uuid not null,
  milestone_id uuid not null,
  slug text not null check (char_length(slug) between 1 and 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 1 and 160),
  position integer not null check (position >= 0),
  required boolean not null,
  body_markdown text not null check (octet_length(body_markdown) <= 1048576),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  section_mapping jsonb not null check (jsonb_typeof(section_mapping) = 'array' and private.bounded_json(section_mapping, 262144, 12, 10000)),
  canonical_ast jsonb not null,
  ast_schema_version integer not null default 1 check (ast_schema_version > 0),
  ast_hash text not null check (ast_hash ~ '^[a-f0-9]{64}$'),
  check (private.valid_ast_storage(canonical_ast, ast_schema_version)),
  primary key (version_id, lesson_id),
  unique (course_id, version_id, lesson_id),
  unique (version_id, slug),
  unique (version_id, position),
  foreign key (course_id, version_id)
    references public.course_versions(course_id, id) on delete restrict,
  foreign key (course_id, lesson_id)
    references public.lesson_identities(course_id, lesson_id) on delete restrict,
  foreign key (course_id, version_id, milestone_id)
    references public.milestone_versions(course_id, version_id, milestone_id) on delete restrict
);
