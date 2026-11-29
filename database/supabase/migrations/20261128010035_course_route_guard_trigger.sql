-- Generated from database/migrations/core/20261128010035_course_route_guard_trigger.sql; edit the source and run npm run db:prepare.
create trigger immutable_course_route
  before update or delete on public.course_routes
  for each row
  execute function private.guard_course_route();
