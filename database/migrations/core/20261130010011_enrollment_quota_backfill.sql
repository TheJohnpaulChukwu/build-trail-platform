update private.user_quotas as quota
set enrollment_count = (
  select count(*) from public.enrollments as enrollment where enrollment.user_id = quota.user_id
);
