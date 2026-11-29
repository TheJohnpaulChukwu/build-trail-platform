-- Generated from database/migrations/core/20261128010034_route_constraint_trigger.sql; edit the source and run npm run db:prepare.
create constraint trigger course_route_integrity
  after insert or update or delete on public.course_routes deferrable initially deferred
  for each row
  execute function private.check_course_integrity();
