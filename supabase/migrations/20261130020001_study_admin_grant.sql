-- Generated from database/migrations/providers/supabase/20261130020001_study_admin_grant.sql; edit the source and run npm run db:prepare.
grant all on public.lesson_progress, private.mutation_receipts, private.security_counters to service_role;
