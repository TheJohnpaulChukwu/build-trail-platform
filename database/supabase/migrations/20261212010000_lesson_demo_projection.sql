-- Generated from database/migrations/core/20261212010000_lesson_demo_projection.sql; edit the source and run npm run db:prepare.
-- Add bounded demo bindings to the existing public teaching projection.
create or replace function private.read_lesson_teaching(target_course_id uuid, target_version_id uuid, target_lesson_id uuid)
  returns jsonb
  language sql
  stable
  security definer
  set search_path = ''
  as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object('sectionId', s.value->>'id', 'stage', s.value->>'stage', 'role', s.value->>'role',
      'demos', coalesce((
        select jsonb_agg(jsonb_build_object('id', demo.value->>'id', 'sectionId', demo.value->>'sectionId', 'preset', demo.value->>'preset') order by demo.ordinality)
        from jsonb_array_elements(l.value->'demos') with ordinality demo
        where demo.value->>'sectionId' = s.value->>'id'
      ), '[]'::jsonb),
      'visuals', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', visual.value->>'id', 'rendererId', visual.value->>'rendererId',
          'sectionId', visual.value->>'sectionId', 'sourceExample', visual.value->>'sourceExample',
          'caption', visual.value->>'caption', 'alternative', visual.value->>'alternative',
          'data', visual.value->'data'
        ) order by visual.ordinality)
        from jsonb_array_elements(l.value->'visuals') with ordinality visual
        where visual.value->>'sectionId' = s.value->>'id'
      ), '[]'::jsonb)
    ) order by s.ordinality)
    from private.course_imports i,
      lateral jsonb_array_elements(i.manifest->'lessons') l,
      lateral jsonb_array_elements(l.value->'sections') with ordinality s
    where i.version_id = v.id and l.value->>'id' = target_lesson_id::text
  ), '[]'::jsonb)
  from public.lesson_versions lv
    join public.course_versions v on v.id = lv.version_id and v.course_id = lv.course_id
    join public.courses c on c.id = v.course_id
    join public.course_versions active on active.id = c.active_version_id and active.course_id = c.id
  where lv.course_id = target_course_id and lv.version_id = target_version_id and lv.lesson_id = target_lesson_id
    and v.state = 'published' and c.visibility = 'listed' and active.state = 'published';
$$;
