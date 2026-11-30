-- Generated from database/migrations/core/20261210010001_read_lesson_teaching_revoke.sql; edit the source and run npm run db:prepare.
revoke all on function private.read_lesson_teaching(uuid, uuid, uuid) from public;
