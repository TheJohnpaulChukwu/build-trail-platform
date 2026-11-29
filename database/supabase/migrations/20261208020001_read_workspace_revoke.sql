-- Generated from database/migrations/providers/supabase/20261208020001_read_workspace_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.read_workspace(uuid), private.read_workspace(uuid) from public, anon, authenticated, service_role;
