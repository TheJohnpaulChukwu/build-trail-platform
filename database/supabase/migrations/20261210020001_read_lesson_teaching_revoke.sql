-- Generated from database/migrations/providers/supabase/20261210020001_read_lesson_teaching_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function public.read_lesson_teaching(uuid, uuid, uuid), private.read_lesson_teaching(uuid, uuid, uuid) from public, anon, authenticated, service_role;
