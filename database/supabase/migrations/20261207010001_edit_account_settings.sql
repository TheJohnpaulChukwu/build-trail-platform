-- Generated from database/migrations/core/20261207010001_edit_account_settings.sql; edit the source and run npm run db:prepare.
create function private.edit_account_settings(operation text, command jsonb)
  returns jsonb
  language plpgsql
  security definer
  set search_path = ''
  as $$
<<settings>>
declare
  actor uuid := private.current_app_user_id();
  request_id uuid := gen_random_uuid();
  attempted_at timestamptz;
  profile public.profiles%rowtype;
  preference public.user_preferences%rowtype;
  receipt private.mutation_receipts%rowtype;
  command_valid boolean;
  command_hash text;
  mutation_id uuid;
  expected_revision bigint;
  retry_after integer;
  has_preference boolean;
  desired_theme text;
  desired_size text;
  desired_font text;
  desired_focus boolean;
  desired_name text;
  changed boolean;
  result jsonb;
begin
  if actor is null then
    return private.study_failure('UNAUTHENTICATED', 'Authentication required', request_id);
  end if;
  -- Name writes lock the profile exclusively before the quota. Upgrading a shared
  -- profile lock after acquiring quota could deadlock with another ordinary save.
  if operation = 'save_profile_name' then
    select * into profile from public.profiles where user_id = actor for update;
  else
    select * into profile from public.profiles where user_id = actor for share;
  end if;
  if profile.account_state is distinct from 'active' then
    return private.study_failure('FORBIDDEN', 'Account unavailable', request_id);
  end if;
  perform 1 from private.user_quotas where user_id = actor for update;
  if not found then
    return private.study_failure('FORBIDDEN', 'Account unavailable', request_id);
  end if;
  attempted_at := clock_timestamp();
  retry_after := private.consume_study_token(actor, 'request', attempted_at);
  if retry_after > 0 then
    return private.study_failure('RATE_LIMITED', 'Request limit reached', request_id, null, retry_after);
  end if;

  command_valid := private.valid_account_settings_command(operation, command);
  if command_valid then
    mutation_id := (command ->> 'mutationId')::uuid;
    command_hash := encode(sha256(convert_to(jsonb_build_object(
      'operation', operation,
      'command', command || jsonb_build_object('schemaVersion', 1)
    )::text, 'UTF8')), 'hex');
    -- Account serialization makes the receipt decision atomic with every study write.
    select * into receipt
    from private.mutation_receipts as saved
    where saved.user_id = actor
      and saved.mutation_id = settings.mutation_id
      and saved.expires_at > attempted_at;
    if found and receipt.operation = edit_account_settings.operation and receipt.request_hash = command_hash then
      result := receipt.result || jsonb_build_object('requestId', request_id, 'replayed', true);
      return result;
    end if;
  end if;

  -- Replays use only the request bucket; all other account attempts use both.
  retry_after := private.consume_study_token(actor, 'study', attempted_at);
  if retry_after > 0 then
    return private.study_failure('RATE_LIMITED', 'Study write limit reached', request_id, null, retry_after);
  end if;
  if not command_valid then
    return private.study_failure('INVALID_INPUT', 'Invalid account settings command', request_id);
  end if;
  if receipt.user_id is not null then
    return private.study_failure('IDEMPOTENCY_MISMATCH', 'Mutation identifier already used', request_id);
  end if;

  if operation = 'save_preferences' then
    expected_revision := (command ->> 'expectedRevision')::bigint;
    select * into preference from public.user_preferences where user_id = actor for update;
    has_preference := found;
    if expected_revision <> coalesce(preference.revision, 0) then
      return private.study_failure('CONFLICT', 'Preferences changed', request_id);
    end if;
    desired_theme := coalesce(command #>> '{patch,theme}', preference.theme, 'system');
    desired_size := coalesce(command #>> '{patch,readingSize}', preference.reading_size, 'normal');
    desired_font := coalesce(command #>> '{patch,readingFont}', preference.reading_font, 'mono');
    desired_focus := coalesce((command #>> '{patch,focus}')::boolean, preference.focus, false);
    changed := not has_preference or preference.theme is distinct from desired_theme
      or preference.reading_size is distinct from desired_size
      or preference.reading_font is distinct from desired_font
      or preference.focus is distinct from desired_focus;
    if changed and preference.revision = 9223372036854775807 then
      return private.study_failure('RETRYABLE_FAILURE', 'Preferences update unavailable', request_id);
    end if;
    -- The account quota lock serializes absent-row creation across all writers.
    if not has_preference then
      insert into public.user_preferences(user_id, theme, reading_size, reading_font, focus, updated_at)
      values (actor, desired_theme, desired_size, desired_font, desired_focus, attempted_at)
      returning * into preference;
    elsif changed then
      update public.user_preferences as saved
      set theme = desired_theme, reading_size = desired_size, reading_font = desired_font,
        focus = desired_focus, revision = saved.revision + 1, updated_at = attempted_at
      where saved.user_id = actor
      returning * into preference;
    end if;
    result := jsonb_build_object('ok', true, 'mutationId', mutation_id, 'replayed', false,
      'data', jsonb_build_object(
        'theme', preference.theme, 'readingSize', preference.reading_size,
        'readingFont', preference.reading_font, 'focus', preference.focus,
        'revision', preference.revision::text,
        'updatedAt', to_char(preference.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      )
    );
  else
    desired_name := command ->> 'displayName';
    if profile.display_name is distinct from desired_name then
      update public.profiles as saved
      set display_name = desired_name, updated_at = attempted_at
      where saved.user_id = actor
      returning * into profile;
    end if;
    -- Personal display text stays out of receipts and mutation acknowledgements.
    result := jsonb_build_object('ok', true, 'mutationId', mutation_id, 'replayed', false,
      'data', jsonb_build_object(
        'updatedAt', to_char(profile.updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      )
    );
  end if;
  insert into private.mutation_receipts as saved(
    user_id, mutation_id, operation, request_hash, result, created_at, expires_at
  ) values (
    actor, mutation_id, operation, command_hash, result,
    attempted_at, attempted_at + interval '168 hours'
  )
  on conflict on constraint mutation_receipts_pkey do update
  set operation = excluded.operation,
    request_hash = excluded.request_hash,
    result = excluded.result,
    created_at = excluded.created_at,
    expires_at = excluded.expires_at
  where saved.expires_at <= attempted_at;
  -- Cleanup is bounded per successful request; the expiry index also supports operators.
  delete from private.mutation_receipts as expired
  where expired.user_id = actor and expired.mutation_id in (
    select saved.mutation_id from private.mutation_receipts as saved
    where saved.user_id = actor and saved.expires_at <= attempted_at
    order by saved.expires_at, saved.mutation_id
    limit 100
  );
  return result || jsonb_build_object('requestId', request_id);
end
$$;
