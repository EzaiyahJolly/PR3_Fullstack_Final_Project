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

### Share the demo from StackBlitz

Import this repository from GitHub in StackBlitz and share the project URL.
Fresh imports use the browser-safe demo project settings in
`src/supabasePublicConfig.js`, so opening the shared URL requires no environment
file. To use a different Supabase project for development or hosting, set both
`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` and restart or rebuild.
Use the client publishable key (or legacy anon key) for browser builds.

Open the URL in a signed-out browser session and verify the published article
list before submitting it.

### Contributor access for demo signups

Apply [the contributor signup migration](supabase/migrations/20261130060000_contributor_signup.sql)
through the Supabase SQL Editor after the contributor applications and drafts
migrations. It uses the existing signup profile trigger and promotes new viewer
profiles to contributor. Current accounts keep their roles, and publishing
still requires an administrator.

For a submission check, open the shared StackBlitz link in an incognito browser.
Sign up with a fresh email, complete email confirmation if prompted, then sign
in. **Markdown editor** should appear in the header. Save an incomplete draft
and reload to verify it is still available to that account.
