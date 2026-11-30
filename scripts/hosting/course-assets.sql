-- Opt-in trusted operator bootstrap, only on a Supabase project with Storage enabled.
-- Run after application migrations. Do not add to the Storage-disabled local baseline.
-- No write policy: only the trusted import tool's administrative credential writes.
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-assets', 'course-assets', false, 26214400,
  array['text/plain', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Refuse to silently adopt a public or differently configured existing bucket.
do $$
begin
  if not exists (
    select 1 from storage.buckets
    where id = 'course-assets' and name = 'course-assets' and not public
      and file_size_limit = 26214400
      and allowed_mime_types = array['text/plain', 'image/png', 'image/jpeg', 'image/webp']
  ) then
    raise exception 'Unexpected course-assets bucket configuration';
  end if;
end
$$;

drop policy if exists buildtrail_course_assets_read on storage.objects;
create policy buildtrail_course_assets_read on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'course-assets'
    and exists (
      select 1 from public.asset_versions asset
      where asset.storage_path = storage.objects.name
    )
  );
-- The subquery uses the caller's existing asset_versions RLS: unpublished,
-- withdrawn and unreferenced objects remain inaccessible, including old editions.
commit;
