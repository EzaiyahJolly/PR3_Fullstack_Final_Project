# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## Supabase setup

The React app uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. With those set, run `npm ci` and `npm run dev`. The available code checks are `npm run lint` and `npm run build`.

### Check the existing profile schema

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

### Administrator article editing

Apply the [admin-only migration](supabase/migrations/20261130040000_admin_only_authoring.sql)
after the contributor applications, draft, and review migrations. If the
public history migration was already applied, this upgrade retires its API.
Existing articles, older revisions, applications, and drafts stay in Supabase.
New article drafts are private to the administrator who creates them.
Publishing an edit updates the current article in place and retains the slug,
original author, and first publication date.

Before applying, check the dashboard-managed article columns and triggers. The
migration uses the columns in the existing review migration. Any existing
trigger that forbids edits to approved rows needs to be reconciled first.

```sql
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in ('articles', 'article_revisions')
order by table_name, ordinal_position;

select t.tgrelid::regclass as relation, pg_get_triggerdef(t.oid) as trigger,
       pg_get_functiondef(t.tgfoid) as trigger_function
from pg_trigger t
where not t.tgisinternal
  and t.tgrelid in ('public.articles'::regclass, 'public.article_revisions'::regclass);
```

1. Sign in as an administrator. Under **Manage articles**, create an article
   with a slug, title, Markdown description, and example. Save it as a private
   draft and confirm it stays off the public list after reloading.
2. Open the saved draft and select **Publish article**. Confirm the article
   opens when signed out.
3. Select the published article and choose **Edit article**. Change its
   Markdown, publish it, and verify that the same public URL shows the new
   text and the history panel is gone.
4. Sign in as a viewer or former contributor and confirm the article editor
   is unavailable while public browsing still works.

The [MVP article sources](content/articles) are ready to paste into new article
drafts. Use the filename without `.md` as the slug and the first heading as the
title. Paste the description and example into their fields without their
headings. Paste the remaining sections into **Additional Markdown**.
