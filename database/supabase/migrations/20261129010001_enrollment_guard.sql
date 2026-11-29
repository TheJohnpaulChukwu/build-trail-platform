-- Generated from database/migrations/core/20261129010001_enrollment_guard.sql; edit the source and run npm run db:prepare.
create function private.guard_enrollment()
  returns trigger
  language plpgsql
  security definer
  set search_path = ''
  as $$
begin
  if tg_op = 'DELETE' then
    -- The account's cascading delete runs after its app_users row is removed.
    if exists (
      select 1
      from private.app_users
      where id = old.user_id
    ) then
      raise exception
        using errcode = '23514', message = 'Enrollment is retained until account deletion';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    -- Trusted imports may retain an older published pin; active-pointer selection
    -- belongs to the future client creation transaction, not this storage guard.
    if not exists (
      select 1
      from public.course_versions
      where course_id = new.course_id
        and id = new.pinned_version_id
        and state = 'published'
    ) then
      raise exception
        using errcode = '23514', message = 'Enrollment requires a published course version';
    end if;
  else
    if new.user_id is distinct from old.user_id
      or new.course_id is distinct from old.course_id
      or new.pinned_version_id is distinct from old.pinned_version_id
    then
      raise exception
        using errcode = '23514', message = 'Enrollment identity and version pin cannot change';
    end if;
    if new.workspace_epoch < old.workspace_epoch
      or new.workspace_revision < old.workspace_revision
      or new.navigation_revision < old.navigation_revision
    then
      raise exception
        using errcode = '23514', message = 'Enrollment counters cannot move backwards';
    end if;
  end if;

  if new.expanded_milestone_ids is null
    or coalesce(array_ndims(new.expanded_milestone_ids), 1) <> 1
    or cardinality(new.expanded_milestone_ids) > 50
  then
    raise exception
      using errcode = '23514', message = 'Expanded milestones must be a bounded one-dimensional array';
  end if;
  if (
    select count(*) <> count(distinct milestone_id)
    from unnest(new.expanded_milestone_ids) as expanded(milestone_id)
  ) then
    raise exception
      using errcode = '23514', message = 'Expanded milestones must be distinct and non-null';
  end if;
  if exists (
    select 1
    from unnest(new.expanded_milestone_ids) as expanded(milestone_id)
    where not exists (
      select 1
      from public.milestone_versions as milestone
      where milestone.course_id = new.course_id
        and milestone.version_id = new.pinned_version_id
        and milestone.milestone_id = expanded.milestone_id
    )
  ) then
    raise exception
      using errcode = '23514', message = 'Expanded milestones must belong to the pinned version';
  end if;

  -- Bound the complete serialized row, including identifiers and counters.
  if octet_length(to_jsonb(new)::text) > 4096 then
    raise exception
      using errcode = '23514', message = 'Serialized enrollment exceeds limit';
  end if;
  return new;
end
$$;
