-- Programme routing, POC ownership, and the RBP research-mentor lifecycle.
-- Safe to run after 001_init.sql through 012_srm_introduction.sql.

alter table public.group_cases
  add column if not exists program_code text,
  add column if not exists poc_owner_id uuid,
  add column if not exists research_mentor_name text,
  add column if not exists research_mentor_sync_user_id uuid,
  add column if not exists research_mentor_intro_sent_at timestamptz,
  add column if not exists pending_research_mentor_name text,
  add column if not exists pending_research_mentor_variant text,
  add column if not exists pending_research_mentor_since timestamptz,
  add column if not exists research_mentor_joined_at timestamptz,
  add column if not exists previous_research_mentor_sync_user_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'group_cases_program_code_check'
  ) then
    alter table public.group_cases add constraint group_cases_program_code_check
      check (program_code is null or program_code in ('PPP', 'RBP', 'CMP'));
  end if;
end $$;

create index if not exists group_cases_program_code_idx
  on public.group_cases (program_code);
create index if not exists group_cases_poc_owner_idx
  on public.group_cases (poc_owner_id);
create index if not exists group_cases_pending_research_mentor_idx
  on public.group_cases (pending_research_mentor_since)
  where pending_research_mentor_name is not null;

-- The email and dashboard are two entry points to one first-writer-wins
-- decision. One row per case is also the "asked once" lock.
create table if not exists public.poc_assignment_requests (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.group_cases(id) on delete cascade,
  token text not null unique,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'ANSWERED')),
  sent_to text not null,
  chosen_poc_owner_id uuid,
  chosen_poc_owner_name text,
  answered_by text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.poc_assignment_requests enable row level security;
revoke all on public.poc_assignment_requests from anon, authenticated;
