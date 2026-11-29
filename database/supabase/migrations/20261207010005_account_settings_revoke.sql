-- Generated from database/migrations/core/20261207010005_account_settings_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.save_preferences(jsonb), public.save_profile_name(jsonb)
from public, buildtrail_reader, buildtrail_user;
