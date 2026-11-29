-- Generated from database/migrations/core/20261128010033_course_constraint_trigger.sql; edit the source and run npm run db:prepare.
create constraint trigger course_integrity
  after insert or update on public.courses deferrable initially deferred
  for each row
  execute function private.check_course_integrity();
