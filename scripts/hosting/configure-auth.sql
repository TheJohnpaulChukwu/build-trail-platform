-- Trusted operator only, after migrations on the explicitly approved project.
-- psql -v ON_ERROR_STOP=1 -v issuer=https://PROJECT.supabase.co/auth/v1 -f ...
-- Connection passwords come from a protected PGPASSFILE, never command arguments.
-- This script does not identify the remote project: verify the connection first.
begin;
select set_config('buildtrail.install_issuer', :'issuer', true);
do $$
declare
  configured_issuer text := current_setting('buildtrail.install_issuer');
begin
  if configured_issuer !~ '^https://[a-z0-9]{20}\.supabase\.co/auth/v1$' then
    raise exception 'Expected the approved hosted Supabase issuer';
  end if;
  if exists (
    select 1 from private.supabase_auth_config
    where issuer <> configured_issuer
  ) then
    raise exception 'Existing issuer differs; reviewed identity migration required';
  end if;
  insert into private.supabase_auth_config(singleton, issuer)
    values (true, configured_issuer)
    on conflict (singleton) do nothing;
  perform private.provision_supabase_identity(id) from auth.users;
end
$$;
commit;
