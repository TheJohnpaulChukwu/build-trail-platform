-- Generated from database/migrations/core/20261128010080_lesson_route_reader_grant.sql; edit the source and run npm run db:prepare.
grant execute on function private.can_read_lesson_route(uuid, uuid, text) to buildtrail_reader, buildtrail_user;
