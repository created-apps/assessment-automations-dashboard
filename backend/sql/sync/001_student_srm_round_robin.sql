-- Run on SYNC, not the Assessment database.
begin;

create table public.student_srm_rotation (
  singleton boolean primary key default true check (singleton),
  activated_at timestamptz not null default now(),
  next_position integer not null default 0
);
insert into public.student_srm_rotation default values;

create table public.student_srm_intro_assignments (
  student_id uuid primary key references public.users(id) on delete cascade,
  srm_id uuid not null references public.dashboard_users(id),
  group_id uuid not null,
  introduced_at timestamptz
);

alter table public.student_srm_rotation enable row level security;
alter table public.student_srm_intro_assignments enable row level security;
revoke all on public.student_srm_rotation, public.student_srm_intro_assignments from anon, authenticated;

create function public.assign_student_srms_round_robin(p_group_id uuid, p_students uuid[])
returns table (student_id uuid, srm_name text, needs_intro boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  rotation public.student_srm_rotation%rowtype;
  assignment public.student_srm_intro_assignments%rowtype;
  kid uuid;
  owners uuid[];
begin
  -- Serialize with existing SYNC triggers and the dashboard's manual assignment.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('srm_kid_assignment'));
  select * into strict rotation from public.student_srm_rotation for update;
  select array_agg(d.id order by case when lower(btrim(d.name)) = 'riya' then 0 else 1 end)
    into owners
    from public.dashboard_users d
    where d.role = 'srm' and lower(btrim(d.name)) in ('riya', 'rashi')
    having count(*) = 2 and count(distinct lower(btrim(d.name))) = 2;
  if owners is null then
    raise exception 'Expected exactly one Riya and one Rashi dashboard account with role srm';
  end if;

  foreach kid in array p_students loop
    if not exists (
      select 1 from public.users u
      join public.user_group_memberships m on m.user_id = u.id
      where u.id = kid and u.role = 'student' and m.group_id = p_group_id and m.role = 'student'
    ) then
      raise exception 'SRM assignment requires a SYNC student membership in this group';
    end if;
    if not exists (
      select 1 from public.users u where u.id = kid and u.created_at >= rotation.activated_at
    ) then
      return query select kid, null::text, false;
      continue;
    end if;
    select a.* into assignment from public.student_srm_intro_assignments a where a.student_id = kid;
    if not found then
      insert into public.student_srm_intro_assignments
        values (kid, owners[rotation.next_position + 1], p_group_id, null)
        returning * into assignment;
      -- The existing SYNC function updates every SRM list atomically, including
      -- any provisional assignment made by a membership trigger.
      perform public.set_student_srm(kid, assignment.srm_id);
      rotation.next_position := (rotation.next_position + 1) % 2;
    end if;
    return query
      select kid, d.name, assignment.introduced_at is null and assignment.group_id = p_group_id
      from public.dashboard_users d
      where d.role = 'srm'
        and coalesce(nullif(btrim(d.kids_assigned_to_srms), ''), '[]')::jsonb @> to_jsonb(kid::text)
      order by d.id
      limit 1;
  end loop;
  update public.student_srm_rotation set next_position = rotation.next_position;
end;
$$;

create function public.finish_student_srm_intro(p_group_id uuid, p_student_id uuid)
returns void language sql security definer set search_path = ''
as $$
  update public.student_srm_intro_assignments
  set introduced_at = now()
  where student_id = p_student_id and group_id = p_group_id and introduced_at is null;
$$;

revoke all on function public.assign_student_srms_round_robin(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.finish_student_srm_intro(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_student_srms_round_robin(uuid, uuid[]) to service_role;
grant execute on function public.finish_student_srm_intro(uuid, uuid) to service_role;
commit;
