begin;

-- Confirm the dashboard-managed publication schema before making changes.
select a.id, a.slug, a.first_published_at, a.published_revision_id,
       r.id, r.article_id, r.author_id, r.title, r.content_markdown
from public.articles a cross join public.article_revisions r
limit 0;

do $$
begin
  if exists (
    select 1 from pg_class
    where oid in ('public.articles'::regclass, 'public.article_revisions'::regclass)
      and not relrowsecurity
  ) then
    raise exception 'The existing article and revision tables must have row level security enabled';
  end if;
end;
$$;

-- EXPLAIN checks the unique slug requirement without inserting anything.
explain insert into public.articles (slug) values ('publication-schema-check')
on conflict (slug) do nothing;

alter table public.contributor_drafts
  add column submitted_by_username text,
  add column review_decision text check (review_decision in ('approved', 'declined')),
  add column reviewed_at timestamptz,
  add column reviewed_by uuid references public.profiles(id),
  add column published_revision_ref text,
  add constraint contributor_drafts_review_state check (
    (review_decision is null and reviewed_at is null and reviewed_by is null and published_revision_ref is null)
    or (review_decision is not null and submitted_at is not null and reviewed_at is not null and reviewed_by is not null
        and (review_decision = 'approved') = (published_revision_ref is not null))
  );

update public.contributor_drafts d
set submitted_by_username = p.username
from public.profiles p
where p.id = d.author_id and d.submitted_at is not null;

create function public.snapshot_submission_username()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select username into new.submitted_by_username from public.profiles where id = new.author_id;
  return new;
end;
$$;

revoke all on function public.snapshot_submission_username() from public, anon, authenticated;

create trigger contributor_drafts_snapshot_username
before update of submitted_at on public.contributor_drafts
for each row
when (old.submitted_at is null and new.submitted_at is not null)
execute function public.snapshot_submission_username();

create index contributor_drafts_pending_review
  on public.contributor_drafts (submitted_at)
  where submitted_at is not null and review_decision is null;

create policy contributor_drafts_read_submissions
  on public.contributor_drafts for select to authenticated
  using (
    submitted_at is not null and (
      (select public.is_contributor_application_administrator())
      or exists (select 1 from public.profiles where id = (select auth.uid()) and role::text = 'contributor')
    )
  );

-- Published data is written through the administrator RPC. Restrictive
-- policies also cover column grants or permissive write policies from the dashboard.
revoke insert, update, delete, truncate on public.articles, public.article_revisions from public, anon, authenticated;
create policy articles_no_client_insert on public.articles as restrictive for insert
  to anon, authenticated with check (false);
create policy articles_no_client_update on public.articles as restrictive for update
  to anon, authenticated using (false) with check (false);
create policy articles_no_client_delete on public.articles as restrictive for delete
  to anon, authenticated using (false);
create policy article_revisions_no_client_insert on public.article_revisions as restrictive for insert
  to anon, authenticated with check (false);
create policy article_revisions_no_client_update on public.article_revisions as restrictive for update
  to anon, authenticated using (false) with check (false);
create policy article_revisions_no_client_delete on public.article_revisions as restrictive for delete
  to anon, authenticated using (false);

create function public.review_contributor_revision(p_draft_id uuid, p_decision text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  reviewer uuid := auth.uid();
  draft public.contributor_drafts;
  article public.articles%rowtype;
  revision_id public.article_revisions.id%type;
  reviewed_time timestamptz := clock_timestamp();
begin
  perform 1 from public.profiles where id = reviewer and role::text = 'administrator' for share;
  if not found then
    raise exception 'Only administrators can decide submissions' using errcode = '42501';
  end if;

  if p_decision is null or p_decision not in ('approved', 'declined') then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;

  select * into draft from public.contributor_drafts
    where id = p_draft_id and submitted_at is not null and review_decision is null
    for update;
  if not found then
    raise exception 'No pending submission was found' using errcode = '55000';
  end if;

  if p_decision = 'approved' then
    if draft.target_slug is null then
      insert into public.articles (slug, created_by)
        values (draft.slug, draft.author_id)
        on conflict (slug) do nothing
        returning * into article;
      if not found then
        raise exception 'That slug already belongs to an article' using errcode = '23505';
      end if;
    else
      select * into article from public.articles where slug = draft.target_slug for update;
      if not found or article.published_revision_id::text is distinct from draft.base_revision_id then
        raise exception 'The published revision changed. Decline this submission and request a fresh edit.'
          using errcode = '55000';
      end if;
    end if;

    insert into public.article_revisions (article_id, author_id, title, status, content_markdown)
      values (
        article.id, draft.author_id, draft.title, 'approved',
        '## Description' || E'\n\n' || draft.description_markdown ||
        E'\n\n' || '## Example' || E'\n\n' || draft.example_markdown ||
        case when draft.additional_markdown ~ '[^[:space:]]' then E'\n\n' || draft.additional_markdown else '' end
      )
      returning id into revision_id;

    update public.articles
      set published_revision_id = revision_id,
          first_published_at = case when draft.target_slug is null then reviewed_time else first_published_at end
      where id = article.id;
  end if;

  update public.contributor_drafts
    set review_decision = p_decision, reviewed_at = reviewed_time, reviewed_by = reviewer,
        published_revision_ref = revision_id::text
    where id = draft.id;
end;
$$;

alter function public.review_contributor_revision(uuid, text) owner to postgres;
revoke all on function public.review_contributor_revision(uuid, text) from public, anon, authenticated;
grant execute on function public.review_contributor_revision(uuid, text) to authenticated;

commit;
