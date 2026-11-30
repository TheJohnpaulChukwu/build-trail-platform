-- Generated from database/migrations/providers/supabase/20261210020002_read_lesson_teaching_grant.sql; edit the source and run npm run db:prepare.
grant execute on function public.read_lesson_teaching(uuid, uuid, uuid) to anon, authenticated;
