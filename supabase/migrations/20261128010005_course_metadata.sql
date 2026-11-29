-- Generated from database/migrations/core/20261128010005_course_metadata.sql; edit the source and run npm run db:prepare.
create function private.valid_course_metadata(document jsonb)
  returns boolean
  language plpgsql
  immutable strict
  set search_path = ''
  as $$
declare
  estimates jsonb;
begin
  if jsonb_typeof(document) <> 'object' then
    return false;
  end if;
  if not private.bounded_json(document, 262144, 12, 10000)
    or (document - array['learningOutcomes', 'tools', 'estimatedHours']) <> '{}'::jsonb
  then
    return false;
  end if;
  if document ? 'learningOutcomes' then
    if not private.valid_string_array(document -> 'learningOutcomes', 20, 300) then
      return false;
    end if;
    if jsonb_array_length(document -> 'learningOutcomes') = 0 then
      return false;
    end if;
  end if;
  if document ? 'tools' then
    if not private.valid_string_array(document -> 'tools', 20, 120) then
      return false;
    end if;
    if jsonb_array_length(document -> 'tools') = 0 then
      return false;
    end if;
  end if;
  if document ? 'estimatedHours' then
    estimates := document -> 'estimatedHours';
    if jsonb_typeof(estimates) <> 'object' then
      return false;
    end if;
    if (estimates - array['min', 'max']) <> '{}'::jsonb
      or not (estimates ? 'min' and estimates ? 'max')
      or jsonb_typeof(estimates -> 'min') <> 'number'
      or jsonb_typeof(estimates -> 'max') <> 'number'
    then
      return false;
    end if;
    if (estimates ->> 'min')::numeric <= 0
      or (estimates ->> 'max')::numeric > 2000
      or (estimates ->> 'min')::numeric > (estimates ->> 'max')::numeric
    then
      return false;
    end if;
  end if;
  return true;
end
$$;
