-- Generated from database/migrations/providers/supabase/20261207020001_account_settings_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.save_preferences(jsonb), public.save_profile_name(jsonb)
to authenticated;
