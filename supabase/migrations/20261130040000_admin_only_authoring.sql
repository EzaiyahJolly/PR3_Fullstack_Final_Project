begin;

-- Retire the old public and authenticated workflows. Existing rows stay stored.
drop function if exists public.get_public_article_history(text);
revoke execute on function public.submit_contributor_application(text) from public, anon, authenticated;
revoke execute on function public.review_contributor_application(uuid, text) from public, anon, authenticated;
revoke execute on function public.save_contributor_draft(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.submit_contributor_draft(uuid) from public, anon, authenticated;
revoke execute on function public.review_contributor_revision(uuid, text) from public, anon, authenticated;
revoke select on public.contributor_applications from public, anon, authenticated;

drop policy contributor_drafts_read_own on public.contributor_drafts;
drop policy contributor_drafts_read_submissions on public.contributor_drafts;
create policy admin_article_drafts_read_own
  on public.contributor_drafts for select to authenticated
  using (
    author_id = (select auth.uid())
    and submitted_at is null
    and (select public.is_contributor_application_administrator())
  );

-- Outside the dashboard, only the current revision is readable, even if
-- an earlier permissive policy grants access to all approved revisions.
create function public.is_current_article_revision(p_revision public.article_revisions.id%type)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from public.articles where published_revision_id = p_revision);
$$;

create policy article_revisions_current_only on public.article_revisions
  as restrictive for select to anon, authenticated
  using (public.is_current_article_revision(id));

create function public.article_edit_token(p_revision public.article_revisions)
returns text
language sql immutable
set search_path = ''
as $$
  select md5(jsonb_build_array(p_revision.id, p_revision.title, p_revision.content_markdown)::text);
$$;

create function public.open_admin_article_edit(p_slug text)
returns table (slug text, title text, content_markdown text, edit_token text)
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_contributor_application_administrator() then
    raise exception 'Only administrators can open article edits' using errcode = '42501';
  end if;
  return query
    select a.slug::text, r.title::text, r.content_markdown::text, public.article_edit_token(r)
    from public.articles a
    join public.article_revisions r on r.id = a.published_revision_id and r.article_id = a.id
    where a.slug = p_slug and r.status = 'approved';
end;
$$;

create function public.save_admin_article_draft(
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
  perform 1 from public.profiles where id = caller and role::text = 'administrator' for share;
  if not found then
    raise exception 'Only administrators can save drafts' using errcode = '42501';
  end if;

  if p_id is null then
    if p_target_slug is not null and not exists (
      select 1 from public.articles a
      join public.article_revisions r on r.id = a.published_revision_id and r.article_id = a.id
      where a.slug = p_target_slug and r.status = 'approved'
        and public.article_edit_token(r) = p_base_revision_id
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

create function public.publish_admin_article_draft(p_id uuid)
returns text
language plpgsql security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  draft public.contributor_drafts;
  article public.articles%rowtype;
  new_revision_id public.article_revisions.id%type;
  body text;
begin
  perform 1 from public.profiles where id = caller and role::text = 'administrator' for share;
  if not found then
    raise exception 'Only administrators can publish articles' using errcode = '42501';
  end if;

  select * into draft from public.contributor_drafts
    where id = p_id and author_id = caller and submitted_at is null for update;
  if not found then
    raise exception 'No editable draft was found' using errcode = '55000';
  end if;

  if draft.title !~ '[^[:space:]]' then
    raise exception 'Enter a title before publishing' using errcode = '22023';
  end if;

  if draft.target_slug is null then
    if draft.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
       or draft.description_markdown !~ '[^[:space:]]' or draft.example_markdown !~ '[^[:space:]]' then
      raise exception 'Enter a lowercase slug, a description, and an example before publishing' using errcode = '22023';
    end if;

    body := '## Description' || E'\n\n' || draft.description_markdown ||
      E'\n\n## Example\n\n' || draft.example_markdown ||
      case when draft.additional_markdown ~ '[^[:space:]]' then E'\n\n' || draft.additional_markdown else '' end;

    insert into public.articles (slug, created_by) values (draft.slug, caller)
      on conflict (slug) do nothing returning * into article;
    if not found then
      raise exception 'That slug already belongs to an article' using errcode = '23505';
    end if;

    insert into public.article_revisions (article_id, author_id, title, status, content_markdown)
      values (article.id, caller, draft.title, 'approved', body) returning id into new_revision_id;
    update public.articles
      set published_revision_id = new_revision_id, first_published_at = clock_timestamp()
      where id = article.id;
  else
    if draft.additional_markdown !~ '[^[:space:]]' then
      raise exception 'Enter article Markdown before publishing' using errcode = '22023';
    end if;

    select * into article from public.articles where slug = draft.target_slug for update;
    if not found then
      raise exception 'The published article no longer exists' using errcode = '55000';
    end if;

    update public.article_revisions r
      set title = draft.title, content_markdown = draft.additional_markdown
      where r.id = article.published_revision_id and r.article_id = article.id
        and r.status = 'approved' and public.article_edit_token(r) = draft.base_revision_id;
    if not found then
      raise exception 'The published article changed. Reopen it before publishing your edit.' using errcode = '55000';
    end if;
  end if;

  -- A published draft has served its purpose. The article is the editable copy.
  delete from public.contributor_drafts where id = draft.id;
  return draft.slug;
end;
$$;

alter function public.is_current_article_revision(public.article_revisions.id%type) owner to postgres;
alter function public.open_admin_article_edit(text) owner to postgres;
alter function public.save_admin_article_draft(uuid, text, text, text, text, text, text, text) owner to postgres;
alter function public.publish_admin_article_draft(uuid) owner to postgres;

revoke all on function public.article_edit_token(public.article_revisions) from public, anon, authenticated;
revoke all on function public.is_current_article_revision(public.article_revisions.id%type) from public, anon, authenticated;
revoke all on function public.open_admin_article_edit(text) from public, anon, authenticated;
revoke all on function public.save_admin_article_draft(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.publish_admin_article_draft(uuid) from public, anon, authenticated;

grant execute on function public.is_current_article_revision(public.article_revisions.id%type) to anon, authenticated;
grant execute on function public.open_admin_article_edit(text) to authenticated;
grant execute on function public.save_admin_article_draft(uuid, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.publish_admin_article_draft(uuid) to authenticated;

commit;
