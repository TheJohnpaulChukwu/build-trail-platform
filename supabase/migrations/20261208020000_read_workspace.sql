-- Generated from database/migrations/providers/supabase/20261208020000_read_workspace.sql; edit the source and run npm run db:prepare.
create function public.read_workspace(target_course_id uuid)
  returns jsonb
  language plpgsql
  stable
  security definer
  set search_path = ''
  as $$
begin
  perform set_config('response.headers', '[{"Cache-Control":"no-store"}]', true);
  begin
    return private.read_workspace(target_course_id);
  exception
    -- Keep cache headers on expected error responses instead of rolling them back.
    when no_data_found then
      perform set_config('response.status', '404', true);
      return jsonb_build_object('code', 'P0002', 'message', 'Not found');
    when insufficient_privilege then
      perform set_config('response.status', '403', true);
      return jsonb_build_object('code', '42501', 'message', 'Account unavailable');
  end;
end;
$$;
