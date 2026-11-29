-- Generated from database/migrations/core/20261128010006_courses.sql; edit the source and run npm run db:prepare.
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  slug text not null check (char_length(slug) between 1 and 80 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  visibility text not null default 'listed' check (visibility in ('listed', 'withdrawn')),
  active_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (slug)
);
