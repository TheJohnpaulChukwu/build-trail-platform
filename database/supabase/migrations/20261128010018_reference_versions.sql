-- Generated from database/migrations/core/20261128010018_reference_versions.sql; edit the source and run npm run db:prepare.
create table public.reference_versions (
  version_id uuid not null,
  course_id uuid not null,
  reference_id uuid not null,
  slug text not null check (char_length(slug) between 1 and 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (char_length(title) between 1 and 160),
  body_markdown text not null check (octet_length(body_markdown) <= 1048576),
  content_hash text not null check (content_hash ~ '^[a-f0-9]{64}$'),
  anchors jsonb not null default '[]' check (private.valid_string_array(anchors, 80, 100) and private.valid_anchors(anchors)),
  canonical_ast jsonb not null,
  ast_schema_version integer not null default 1 check (ast_schema_version > 0),
  ast_hash text not null check (ast_hash ~ '^[a-f0-9]{64}$'),
  check (private.valid_ast_storage(canonical_ast, ast_schema_version)),
  primary key (version_id, reference_id),
  unique (version_id, slug),
  unique (course_id, version_id, reference_id),
  foreign key (course_id, version_id)
    references public.course_versions(course_id, id) on delete restrict
);
