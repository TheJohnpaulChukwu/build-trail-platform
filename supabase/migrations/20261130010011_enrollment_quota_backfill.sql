-- Generated from database/migrations/core/20261130010011_enrollment_quota_backfill.sql; edit the source and run npm run db:prepare.
update private.user_quotas as quota
set enrollment_count = (
  select count(*) from public.enrollments as enrollment where enrollment.user_id = quota.user_id
);
