create constraint trigger course_integrity
  after insert or update on public.courses deferrable initially deferred
  for each row
  execute function private.check_course_integrity();
