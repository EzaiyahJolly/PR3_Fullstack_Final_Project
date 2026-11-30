# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Contributor applications

The React app uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. With those set, run `npm ci` and `npm run dev`. The available code checks are `npm run lint` and `npm run build`.

### Check the existing Supabase schema

This repository does not recreate the dashboard-managed profiles or article schema. Before applying the migration, run this read-only query in the Supabase SQL Editor and check that:

- `public.profiles.id` is a UUID primary key or unique key tied to the Auth user ID.
- `public.profiles.username` is populated for the applicant and `role` permits the exact values `viewer`, `contributor`, and `administrator`. There is already an administrator profile.
- The signup trigger assigns viewers a fixed or default role. Review any existing API-callable privileged profile functions that can write roles. They must not accept role changes from untrusted callers.

```sql
select column_name, data_type, udt_schema, udt_name, is_nullable, column_default
from information_schema.columns
where table_schema = 'public' and table_name = 'profiles'
order by ordinal_position;

select conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.profiles'::regclass;

select role::text, count(*) from public.profiles group by 1 order by 1;

select e.enumlabel
from pg_attribute a
join pg_enum e on e.enumtypid = a.atttypid
where a.attrelid = 'public.profiles'::regclass and a.attname = 'role'
order by e.enumsortorder;

select t.tgrelid::regclass as relation, pg_get_triggerdef(t.oid) as trigger,
       pg_get_functiondef(t.tgfoid) as trigger_function
from pg_trigger t
where not t.tgisinternal and t.tgrelid in ('public.profiles'::regclass, 'auth.users'::regclass);

select p.oid::regprocedure as routine, pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
  and (has_function_privilege('authenticated', p.oid, 'execute')
       or has_function_privilege('anon', p.oid, 'execute'));
```

If the dashboard uses a different role name or its enum or check constraint lacks `contributor`, use the query results to adapt the migration before applying it. Apply the full [contributor applications migration](supabase/migrations/20261130000000_contributor_applications.sql) once in the Supabase SQL Editor. The migration supports the existing profile and Auth setup and leaves the article tables alone.

### Verify with two accounts

1. In a signed-out browser, open the wiki and browse the Logistic Regression article.
2. Sign in as a viewer, enter a reason, and submit. Confirm **Pending review** appears and the submission form is hidden.
3. In a separate browser session, sign in as an administrator. Refresh the pending list, find the viewer's application, and decline it.
4. Back in the viewer session, select **Refresh applications**. Confirm **Declined** and **Role: viewer**, then submit again.
5. In the administrator session, refresh and approve the new application. Confirm it leaves the pending list.
6. In the viewer session, refresh again. Confirm **Approved**, **Role: contributor**, and that the application form is hidden.

## Contributor drafts and edit proposals

Apply the contributor applications migration first and approve a viewer to create a contributor test account. Before applying the [draft migration](supabase/migrations/20261130010000_contributor_drafts.sql), verify the existing article schema in the Supabase SQL Editor:

```sql
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name in ('articles', 'article_revisions')
order by table_name, ordinal_position;

select conrelid::regclass as relation, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.articles'::regclass
  and conname = 'articles_published_revision_fk';
```

The migration expects `public.articles.slug` and `public.articles.published_revision_id`, with `articles_published_revision_fk` linking the latter to the revision used by the public wiki. The public relationship name is present in Git, while the pointer column and its definition need confirmation against the dashboard. Apply the full migration if the schema matches.

### Verify as a contributor

1. Choose **New article**, enter a title, and select **Save private draft**. Reload and reopen it from **Your drafts and proposals**.
2. Supply a lowercase hyphenated slug, a Markdown description, and an example. Add definitions or limitations in **Additional Markdown** if needed. Choose **Logistic Regression** in the link picker and insert its link. Confirm the preview renders formatting and the link.
3. Submit for review. Confirm the entry shows **Submitted** and the editor is read-only. In a separate signed-out window, confirm the new title is absent from the public list.
4. Choose **Logistic Regression** under **Published article**, then **Propose an edit**. Its existing Markdown starts in **Additional Markdown** so you can move content into the description and example fields and keep or revise the remaining text.
5. Submit the edit and confirm the signed-out article still shows its current published content. A second contributor should see only their own drafts and proposals.

Both submission types are staged for the next milestone. The published article pointer and approved revisions are untouched. The publishing workflow will need to check the staged slug or base revision again when approving and assemble the description, example, and additional Markdown in preview order.

## Review and publish revisions

Run this read-only SQL in the Supabase SQL Editor before applying the
[review migration](supabase/migrations/20261130020000_revision_review.sql).
The browser code in Git establishes the public relationship and Markdown fields.
The remaining write requirements depend on the dashboard-managed tables.

```sql
select table_name, column_name, data_type, udt_name, is_nullable, column_default, is_identity
from information_schema.columns
where table_schema = 'public'
  and table_name in ('articles', 'article_revisions')
order by table_name, ordinal_position;

select conrelid::regclass as relation, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid in ('public.articles'::regclass, 'public.article_revisions'::regclass)
order by 1, 2;

select tablename, indexname, indexdef
from pg_indexes
where schemaname = 'public' and tablename in ('articles', 'article_revisions');

select tablename, policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public' and tablename in ('articles', 'article_revisions');

select t.tgrelid::regclass as relation, pg_get_triggerdef(t.oid) as trigger,
       pg_get_functiondef(t.tgfoid) as trigger_function
from pg_trigger t
where not t.tgisinternal
  and t.tgrelid in ('public.articles'::regclass, 'public.article_revisions'::regclass);

select p.oid::regprocedure as routine, pg_get_functiondef(p.oid) as definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f' and p.prosecdef
  and (has_function_privilege('authenticated', p.oid, 'execute')
       or has_function_privilege('anon', p.oid, 'execute'))
  and pg_get_functiondef(p.oid) ~* 'articles|article_revisions';
```

The migration expects the following from the live schema:

- Both tables have generated `id` keys. Articles have a unique `slug`, a
  nullable `published_revision_id`, and a `published_at` timestamp. Inserting
  only the slug must be allowed before the first revision exists.
- Revisions accept `article_id`, `author_id` (the contributor's profile ID),
  `title`, and `content_markdown`. Extra required fields need defaults or
  explicit values in the migration. Public RLS must show the newly pointed-to
  revision and keep staging data private. Any status-based RLS requirements
  need to be accounted for before applying.
- Existing triggers must preserve `published_at` when updating the pointer.
  Audit any earlier privileged publishing RPCs for independent write access.

If these assumptions differ from the SQL Editor output, adapt the migration to
the live schema before applying. Apply the full review migration after the
contributor applications and draft migrations.

### Verify review and publication

1. As a contributor, save a private draft and submit a different new article.
   A second contributor can open and read the submission in **Submitted revisions**.
   The private draft stays out of that queue. Viewers and signed-out visitors
   have no review queue.
2. In an administrator session, open the new article in the queue and select
   **Approve and publish**. Open the article signed out and confirm the
   description, example, and wiki links render.
3. Submit two edits based on that article's current approved revision. Verify
   the signed-out article shows the original text while they are pending.
   Approve one edit, then try approving the other. The second approval should
   be rejected as stale. Decline it and confirm the author sees that decision
   after reloading. The original revision should still exist, and the article's
   original `published_at` should be unchanged.

### Public launch

Publish the 5–10 articles selected for launch through the contributor and
administrator workflow. Configure the static host to run `npm ci` followed
by `npm run build` and serve `dist`. Set `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY` in the host's build environment. Set the
public site's origin in Supabase Auth's Site URL and allowed redirect URLs
before testing signup and email confirmation. On the public URL, verify
signed-out article browsing, an internal wiki link, signup/login, and the
review workflow with test accounts.

#### Launch article sources

The [article source folder](content/articles) contains the seven supplied Markdown
articles. Together with the existing Logistic Regression article, they make an
eight-article launch set. Retain the `logistic-regression` slug because several
articles link to it.

For each file, start a new draft as a contributor. Use the filename without
`.md` as its slug and the first heading as its title. Paste the text under
**Description** and **Example** into their respective fields, omitting those
headings since the editor adds them. Paste the remaining sections, with their
headings and links, into **Additional Markdown**. Check the preview and submit.
After an administrator approves all seven, open the articles signed out and
follow their related links.
