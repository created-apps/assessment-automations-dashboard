-- Existing roster entries stay outside the new-student rollout.
alter table public.case_students
  add column auto_srm_pending boolean not null default false,
  add column auto_srm_retry_at timestamptz;

alter table public.case_students
  alter column auto_srm_pending set default true;

create index case_students_auto_srm_pending
  on public.case_students (auto_srm_retry_at, added_at, id)
  where auto_srm_pending and status = 'ACTIVE';
