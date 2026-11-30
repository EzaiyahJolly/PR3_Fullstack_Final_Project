begin;

-- Check the columns used by the existing public wiki and this staging workflow.
select a.slug, a.published_revision_id, p.id, p.role
from public.articles a cross join public.profiles p
limit 0;

create table public.contributor_drafts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  target_slug text,
  base_revision_id text,
  slug text not null default '',
  title text not null default '',
  description_markdown text not null default '',
  example_markdown text not null default '',
  additional_markdown text not null default '',
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  check ((target_slug is null) = (base_revision_id is null)),
  check (target_slug is null or slug = target_slug),
  check (char_length(slug) <= 120 and char_length(title) <= 200),
  check (char_length(description_markdown) <= 20000 and char_length(example_markdown) <= 20000
         and char_length(additional_markdown) <= 100000),
  check (submitted_at is null or (
    (target_slug is not null or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
    and title ~ '[^[:space:]]'
    and description_markdown ~ '[^[:space:]]'
    and example_markdown ~ '[^[:space:]]'
  ))
);

create index contributor_drafts_author_updated
  on public.contributor_drafts (author_id, updated_at desc);

alter table public.contributor_drafts enable row level security;
revoke all on public.contributor_drafts from public, anon, authenticated;
grant select on public.contributor_drafts to authenticated;

create policy contributor_drafts_read_own
  on public.contributor_drafts for select to authenticated
  using (
    author_id = (select auth.uid())
    and exists (select 1 from public.profiles where id = (select auth.uid()) and role::text = 'contributor')
  );

create function public.save_contributor_draft(
  p_id uuid,
  p_target_slug text,
  p_base_revision_id text,
  p_slug text,
  p_title text,
  p_description_markdown text,
  p_example_markdown text,
  p_additional_markdown text
)
returns public.contributor_drafts
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.contributor_drafts;
  caller uuid := auth.uid();
begin
  perform 1 from public.profiles where id = caller and role::text = 'contributor' for share;
  if not found then
    raise exception 'Only contributors can save drafts' using errcode = '42501';
  end if;

  if p_id is null then
    if p_target_slug is not null and not exists (
      select 1 from public.articles
      where slug = p_target_slug and published_revision_id::text = p_base_revision_id
    ) then
      raise exception 'The published article changed. Reopen it before starting an edit.' using errcode = '55000';
    end if;

    insert into public.contributor_drafts (
      author_id, target_slug, base_revision_id, slug, title, description_markdown,
      example_markdown, additional_markdown
    ) values (
      caller, p_target_slug, p_base_revision_id, coalesce(p_target_slug, trim(p_slug)),
      trim(p_title), p_description_markdown, p_example_markdown, p_additional_markdown
    ) returning * into saved;
  else
    update public.contributor_drafts
      set slug = coalesce(target_slug, trim(p_slug)), title = trim(p_title),
          description_markdown = p_description_markdown, example_markdown = p_example_markdown,
          additional_markdown = p_additional_markdown, updated_at = now()
      where id = p_id and author_id = caller and submitted_at is null
      returning * into saved;
    if not found then
      raise exception 'No editable draft was found' using errcode = '42501';
    end if;
  end if;

  return saved;
end;
$$;

create function public.submit_contributor_draft(p_id uuid)
returns public.contributor_drafts
language plpgsql
security definer
set search_path = ''
as $$
declare
  draft public.contributor_drafts;
  caller uuid := auth.uid();
begin
  perform 1 from public.profiles where id = caller and role::text = 'contributor' for share;
  if not found then
    raise exception 'Only contributors can submit drafts' using errcode = '42501';
  end if;

  select * into draft from public.contributor_drafts
    where id = p_id and author_id = caller and submitted_at is null
    for update;
  if not found then
    raise exception 'No editable draft was found' using errcode = '42501';
  end if;

  if (draft.target_slug is null and draft.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$')
     or draft.title !~ '[^[:space:]]'
     or draft.description_markdown !~ '[^[:space:]]' or draft.example_markdown !~ '[^[:space:]]' then
    raise exception 'Enter a title, a lowercase slug, a description, and an example before submitting' using errcode = '22023';
  end if;

  if draft.target_slug is null and exists (
    select 1 from public.articles where slug = draft.slug and published_revision_id is not null
  ) then
    raise exception 'That slug is already published. Use a different slug or propose an edit.' using errcode = '23505';
  elsif draft.target_slug is not null and not exists (
    select 1 from public.articles
    where slug = draft.target_slug and published_revision_id::text = draft.base_revision_id
  ) then
    raise exception 'The published article changed. Start a new edit from the latest version.' using errcode = '55000';
  end if;

  update public.contributor_drafts
    set submitted_at = now(), updated_at = now()
    where id = p_id returning * into draft;
  return draft;
end;
$$;

alter function public.save_contributor_draft(uuid, text, text, text, text, text, text, text) owner to postgres;
alter function public.submit_contributor_draft(uuid) owner to postgres;
revoke all on function public.save_contributor_draft(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.submit_contributor_draft(uuid) from public, anon, authenticated;
grant execute on function public.save_contributor_draft(uuid, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.submit_contributor_draft(uuid) to authenticated;

commit;
