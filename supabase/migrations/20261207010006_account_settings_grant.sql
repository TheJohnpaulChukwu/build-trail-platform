-- Generated from database/migrations/core/20261207010006_account_settings_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.save_preferences(jsonb), public.save_profile_name(jsonb)
to buildtrail_user;
