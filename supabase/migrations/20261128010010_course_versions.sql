-- Generated from database/migrations/core/20261128010010_course_versions.sql; edit the source and run npm run db:prepare.
create table public.course_versions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete restrict,
  version_label text not null check (char_length(version_label) <= 80 and version_label ~ '^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$'),
  schema_version integer not null default 1 check (schema_version > 0),
  renderer_schema_version integer not null default 1 check (renderer_schema_version > 0),
  state text not null default 'draft' check (state in ('draft', 'ready', 'published', 'invalid')),
  source_hash text not null check (source_hash ~ '^[a-f0-9]{64}$'),
  manifest_hash text not null check (manifest_hash ~ '^[a-f0-9]{64}$'),
  title text not null check (title ~ '[^[:space:]]' and char_length(title) between 1 and 160),
  summary text not null check (summary ~ '[^[:space:]]' and char_length(summary) between 1 and 1200),
  language text not null check (language ~ '[^[:space:]]' and char_length(language) between 1 and 40),
  prerequisites jsonb not null default '[]' check (private.valid_string_array(prerequisites, 20, 300)),
  metadata jsonb not null default '{}' check (private.valid_course_metadata(metadata)),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  check ((state = 'published') = (published_at is not null)),
  unique (course_id, id),
  unique (course_id, version_label)
);
