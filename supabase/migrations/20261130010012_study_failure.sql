-- Generated from database/migrations/core/20261130010012_study_failure.sql; edit the source and run npm run db:prepare.
create function private.study_failure(
  code text,
  message text,
  request_id uuid,
  current_epoch text default null,
  retry_after integer default null
)
  returns jsonb
  language sql
  immutable
  set search_path = ''
  as $$
  select jsonb_build_object(
    'ok', false,
    'error', jsonb_strip_nulls(jsonb_build_object(
      'code', code,
      'message', message,
      'requestId', request_id,
      'currentWorkspaceEpoch', current_epoch,
      'retryAfterSeconds', retry_after
    ))
  );
$$;
