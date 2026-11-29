-- Generated from database/migrations/providers/supabase/20261208020002_read_workspace_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.read_workspace(uuid) to authenticated;
