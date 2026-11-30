begin;

create policy contributor_drafts_admin_read_own
  on public.contributor_drafts for select to authenticated
  using (
    author_id = (select auth.uid())
    and (select public.is_contributor_application_administrator())
  );

create or replace function public.save_contributor_draft(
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
  perform 1 from public.profiles where id = caller and role::text in ('contributor', 'administrator') for share;
  if not found then
    raise exception 'Only contributors and administrators can save drafts' using errcode = '42501';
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

create or replace function public.submit_contributor_draft(p_id uuid)
returns public.contributor_drafts
language plpgsql
security definer
set search_path = ''
as $$
declare
  draft public.contributor_drafts;
  caller uuid := auth.uid();
begin
  perform 1 from public.profiles where id = caller and role::text in ('contributor', 'administrator') for share;
  if not found then
    raise exception 'Only contributors and administrators can submit drafts' using errcode = '42501';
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

-- Publish an administrator's own draft in one transaction. A failed
-- publication rolls back submission and leaves the draft editable.
create function public.publish_administrator_draft(p_id uuid)
returns public.contributor_drafts
language plpgsql
security definer
set search_path = ''
as $$
declare
  published public.contributor_drafts;
begin
  perform 1 from public.profiles
    where id = auth.uid() and role::text = 'administrator' for share;
  if not found then
    raise exception 'Only administrators can publish drafts' using errcode = '42501';
  end if;

  -- Submission verifies ownership before the approval RPC is called.
  perform public.submit_contributor_draft(p_id);
  perform public.review_contributor_revision(p_id, 'approved');
  select * into strict published from public.contributor_drafts where id = p_id;
  return published;
end;
$$;

alter function public.publish_administrator_draft(uuid) owner to postgres;
revoke all on function public.publish_administrator_draft(uuid) from public, anon, authenticated;
grant execute on function public.publish_administrator_draft(uuid) to authenticated;

commit;
