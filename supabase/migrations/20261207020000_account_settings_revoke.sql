-- Generated from database/migrations/providers/supabase/20261207020000_account_settings_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.save_preferences(jsonb), public.save_profile_name(jsonb)
from anon, authenticated;
