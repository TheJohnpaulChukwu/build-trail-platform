-- Generated from database/migrations/core/20261128010000_content_reader_role.sql; edit the source and run npm run db:prepare.
do $$
begin
  if not exists (
    select 1
    from pg_roles
    where rolname = 'buildtrail_reader'
  ) then
    create role buildtrail_reader nologin nosuperuser nobypassrls;
  elsif exists (
    select 1
    from pg_roles
    where rolname = 'buildtrail_reader'
      and (rolcanlogin
        or rolsuper
        or rolbypassrls
        or rolcreaterole
        or rolcreatedb
        or rolreplication)
  ) or exists (
    select 1
    from pg_auth_members
    where member = (
      select oid
      from pg_roles
      where rolname = 'buildtrail_reader'
    )
  ) then
    raise exception 'Existing buildtrail_reader role has unsafe capabilities';
  end if;
end
$$;
