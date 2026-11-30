begin;

-- Keep the underlying profiles, drafts, and historical revisions protected.
-- The public API returns only approved revisions and their attribution fields.
create function public.get_public_article_history(p_slug text)
returns table (
  revision_id text,
  title text,
  content_markdown text,
  author_username text,
  revision_at timestamptz,
  first_published_at timestamptz,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    r.id::text,
    r.title::text,
    r.content_markdown::text,
    coalesce(nullif(d.submitted_by_username, ''), p.username::text),
    coalesce(d.reviewed_at, r.created_at),
    a.first_published_at,
    r.id = a.published_revision_id
  from public.articles as a
  join public.article_revisions as current_revision
    on current_revision.article_id = a.id
    and current_revision.id = a.published_revision_id
    and current_revision.status = 'approved'
  join public.article_revisions as r
    on r.article_id = a.id and r.status = 'approved'
  left join public.profiles as p on p.id = r.author_id
  left join lateral (
    select draft.submitted_by_username, draft.reviewed_at
    from public.contributor_drafts as draft
    where draft.published_revision_ref = r.id::text
      and draft.author_id = r.author_id
      and draft.review_decision = 'approved'
    order by draft.reviewed_at desc
    limit 1
  ) as d on true
  where a.slug = p_slug
  order by (r.id = a.published_revision_id) desc,
           coalesce(d.reviewed_at, r.created_at) desc,
           r.id desc;
$$;

alter function public.get_public_article_history(text) owner to postgres;
revoke all on function public.get_public_article_history(text) from public, anon, authenticated;
grant execute on function public.get_public_article_history(text) to anon, authenticated;

commit;
