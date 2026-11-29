-- Generated from database/migrations/core/20261205010001_checklists_lesson_index.sql; edit the source and run npm run db:prepare.
create index checklist_answers_item_idx on public.checklist_answers(course_id, lesson_id, item_id, kind);
