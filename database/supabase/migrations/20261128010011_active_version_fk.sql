-- Generated from database/migrations/core/20261128010011_active_version_fk.sql; edit the source and run npm run db:prepare.
alter table public.courses
  add constraint courses_active_version_fk
    foreign key (id, active_version_id)
    references public.course_versions(course_id, id) on delete restrict
    deferrable initially deferred;
