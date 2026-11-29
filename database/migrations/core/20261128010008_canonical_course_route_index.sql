create unique index course_routes_one_canonical on public.course_routes(course_id)
where is_canonical;
