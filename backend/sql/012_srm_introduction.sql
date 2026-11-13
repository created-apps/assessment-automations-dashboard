-- The SRM introduction: a new action kind, sent (or queued until the family
-- joins) from the dashboard's "Introduce SRM" action.
--
-- Both kind columns are TEXT + CHECK, so adding a kind is a swap of the two
-- constraints. The names are the ones Postgres gave the inline checks in
-- 001_init.sql and 007_queued_actions.sql.
--
-- Run once in the Supabase SQL editor, BEFORE deploying the code that uses it:
-- until then, an SRM introduction is refused by the database.

alter table public.case_actions drop constraint if exists case_actions_kind_check;
alter table public.case_actions add  constraint case_actions_kind_check
  check (kind in ('ADD_MENTOR', 'CS_ASSESSMENT', 'PROTOTYPING_ASSESSMENT', 'SCHEDULE_MEETING', 'INTRODUCE_SRM'));

alter table public.queued_actions drop constraint if exists queued_actions_kind_check;
alter table public.queued_actions add  constraint queued_actions_kind_check
  check (kind in ('ADD_MENTOR', 'CS_ASSESSMENT', 'PROTOTYPING_ASSESSMENT', 'SCHEDULE_MEETING', 'INTRODUCE_SRM'));
