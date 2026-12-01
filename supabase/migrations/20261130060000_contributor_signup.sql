begin;

-- The existing signup trigger owns profile creation and username validation.
-- Upgrade new viewer profiles as part of that same transaction.
create function public.promote_new_contributor_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
    set role = 'contributor'
    where id = new.id and role::text = 'viewer';
  return null;
end;
$$;

alter function public.promote_new_contributor_profile() owner to postgres;
revoke all on function public.promote_new_contributor_profile() from public, anon, authenticated;

-- This runs after guard_contributor_profile_role. Direct client inserts must
-- still pass the existing role checks before the trusted promotion occurs.
create trigger promote_new_contributor_profile
after insert on public.profiles
for each row
when (new.role::text = 'viewer')
execute function public.promote_new_contributor_profile();

commit;
