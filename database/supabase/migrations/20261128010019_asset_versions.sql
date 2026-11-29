-- Generated from database/migrations/core/20261128010019_asset_versions.sql; edit the source and run npm run db:prepare.
create table public.asset_versions (
  version_id uuid not null,
  course_id uuid not null,
  asset_id uuid not null,
  storage_path text not null unique check (char_length(storage_path) between 1 and 512 and storage_path !~ '(^/|(^|/)\.\.(/|$)|\\)'),
  media_type text not null check (media_type in (
    'image/png', 'image/jpeg', 'image/webp',
    'application/zip', 'text/plain', 'text/markdown', 'application/json',
    'application/toml', 'application/yaml', 'text/x-python', 'text/x-shellscript'
  )),
  bytes bigint not null check (bytes between 0 and 26214400),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  purpose text not null check (purpose in ('image', 'starter', 'starter_archive')),
  check (
    (purpose = 'image'
      and media_type in ('image/png', 'image/jpeg', 'image/webp')
      and bytes <= 5242880)
    or (purpose <> 'image'
      and media_type not in ('image/png', 'image/jpeg', 'image/webp'))
  ),
  check (storage_path !~ '[[:cntrl:]]' and storage_path !~ '(^|/)\.?(/|$)' and storage_path !~ '//'),
  primary key (version_id, asset_id),
  foreign key (course_id, version_id)
    references public.course_versions(course_id, id) on delete restrict
);
