-- Generated from database/migrations/core/20261209010002_course_imports_revoke.sql; edit the source and run npm run db:prepare.
revoke all on private.course_imports from public, buildtrail_user;
