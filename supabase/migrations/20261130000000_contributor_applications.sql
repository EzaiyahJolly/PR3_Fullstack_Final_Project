begin;

-- Verify the dashboard-managed profile schema before creating any objects.
do $$
declare
  profile_role public.profiles.role%type;
begin
  profile_role := 'viewer';
  profile_role := 'contributor';
  profile_role := 'administrator';

  if not exists (select 1 from public.profiles where role::text = 'administrator') then
    raise exception 'Expected an existing profiles row with role administrator. Check the live role values before applying.';
  end if;
end;
$$;

create table public.contributor_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  applicant_username text not null,
  motivation text not null check (char_length(trim(motivation)) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id),
  check (
    (status = 'pending' and reviewed_at is null and reviewed_by is null)
    or (status <> 'pending' and reviewed_at is not null and reviewed_by is not null)
  )
);

create unique index contributor_applications_one_pending_per_viewer
  on public.contributor_applications (applicant_id) where status = 'pending';

alter table public.contributor_applications enable row level security;
revoke all on public.contributor_applications from public, anon, authenticated;
grant select on public.contributor_applications to authenticated;

-- The definer reads only the caller's role, even if profiles RLS limits reads.
create function public.is_contributor_application_administrator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role::text = 'administrator'
  );
$$;

create policy contributor_applications_read
  on public.contributor_applications for select to authenticated
  using (applicant_id = (select auth.uid()) or
         (select public.is_contributor_application_administrator()));

-- Keep existing profile policies. Guard the actual role written after other
-- triggers have run, including writes through user-facing profile upserts.
create function public.guard_contributor_profile_role()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user in ('postgres', 'supabase_admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.role::text is distinct from 'viewer' then
      raise exception 'New profiles must have the viewer role' using errcode = '42501';
    end if;
  elsif new.role is distinct from old.role then
    raise exception 'Profile role changes require a trusted operation' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger guard_contributor_profile_role
after insert or update on public.profiles
for each row execute function public.guard_contributor_profile_role();

create function public.submit_contributor_application(p_motivation text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  applicant public.profiles%rowtype;
begin
  select * into applicant from public.profiles
    where id = auth.uid() and role::text = 'viewer'
    for update;
  if not found then
    raise exception 'Only viewers can apply' using errcode = '42501';
  end if;

  if p_motivation is null or char_length(trim(p_motivation)) not between 1 and 1000 then
    raise exception 'Enter a reason of 1 to 1000 characters' using errcode = '22023';
  end if;

  insert into public.contributor_applications (applicant_id, applicant_username, motivation)
    values (applicant.id, applicant.username, trim(p_motivation))
    on conflict (applicant_id) where status = 'pending' do nothing;
  if not found then
    raise exception 'You already have a pending application' using errcode = '23505';
  end if;
end;
$$;

create function public.review_contributor_application(p_application_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  applicant_id_to_review uuid;
begin
  perform 1 from public.profiles
    where id = auth.uid() and role::text = 'administrator'
    for share;
  if not found then
    raise exception 'Only administrators can review applications' using errcode = '42501';
  end if;

  if p_decision is null or p_decision not in ('approved', 'declined') then
    raise exception 'Invalid application decision' using errcode = '22023';
  end if;

  -- Match submission's lock order: applicant profile, then application.
  select applicant_id into applicant_id_to_review
    from public.contributor_applications where id = p_application_id;
  if not found then
    raise exception 'Application does not exist' using errcode = 'P0002';
  end if;
  perform 1 from public.profiles where id = applicant_id_to_review for update;

  update public.contributor_applications
    set status = p_decision, reviewed_at = now(), reviewed_by = auth.uid()
    where id = p_application_id and status = 'pending';
  if not found then
    raise exception 'Application has already been reviewed' using errcode = '55000';
  end if;

  if p_decision = 'approved' then
    update public.profiles set role = 'contributor'
      where id = applicant_id_to_review and role::text = 'viewer';
    if not found then
      raise exception 'Applicant must still be a viewer' using errcode = '55000';
    end if;
  end if;
end;
$$;

alter function public.is_contributor_application_administrator() owner to postgres;
alter function public.submit_contributor_application(text) owner to postgres;
alter function public.review_contributor_application(uuid, text) owner to postgres;

revoke all on function public.guard_contributor_profile_role() from public, anon, authenticated;
revoke all on function public.is_contributor_application_administrator() from public, anon, authenticated;
revoke all on function public.submit_contributor_application(text) from public, anon, authenticated;
revoke all on function public.review_contributor_application(uuid, text) from public, anon, authenticated;
grant execute on function public.is_contributor_application_administrator() to authenticated;
grant execute on function public.submit_contributor_application(text) to authenticated;
grant execute on function public.review_contributor_application(uuid, text) to authenticated;

commit;
