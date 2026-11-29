-- Generated from database/migrations/core/20261128010021_owner_reader.sql; edit the source and run npm run db:prepare.
create function private.is_platform_owner()
  returns boolean
  language sql
  stable
  security definer
  set search_path = ''
  as $$
  select
    exists (
      select 1
      from private.platform_owner o
        join public.profiles p on p.user_id = o.user_id
      where o.user_id = (
          select
            private.current_app_user_id()
      )
        and p.account_state = 'active'
    );
$$;
