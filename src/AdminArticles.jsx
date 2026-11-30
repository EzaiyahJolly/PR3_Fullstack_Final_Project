import { useEffect, useState } from 'react';
import DraftMarkdown from './DraftMarkdown';
import { supabase } from './supabaseClient';

const emptyDraft = {
  id: null,
  target_slug: null,
  base_revision_id: null,
  slug: '',
  title: '',
  description_markdown: '',
  example_markdown: '',
  additional_markdown: '',
};

export default function AdminArticles({ userId, onPublished }) {
  const [drafts, setDrafts] = useState(null);
  const [articles, setArticles] = useState([]);
  const [editor, setEditor] = useState(emptyDraft);
  const [articleSlug, setArticleSlug] = useState('');
  const [linkSlug, setLinkSlug] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [draftLoadError, setDraftLoadError] = useState('');
  const [articleLoadError, setArticleLoadError] = useState('');

  useEffect(() => {
    let active = true;
    async function loadWorkspace() {
      const [saved, published] = await Promise.all([
        supabase.from('contributor_drafts').select('*').eq('author_id', userId).is('submitted_at', null).order('updated_at', { ascending: false }),
        supabase.from('articles')
          .select('slug, revision:article_revisions!articles_published_revision_fk!inner(title)')
          .order('slug'),
      ]);
      if (!active) return;
      setDrafts(saved.data ?? []);
      setDraftLoadError(saved.error?.message ?? '');
      setArticles(published.data ?? []);
      setArticleLoadError(published.error?.message ?? '');
    }
    loadWorkspace();
    return () => { active = false; };
  }, [userId]);

  function replaceEditor(nextDraft) {
    setEditor(nextDraft);
    setDirty(false);
    setError('');
    setMessage('');
  }

  function openDraft(nextDraft) {
    if (!dirty || window.confirm('Discard unsaved changes to this draft?')) {
      replaceEditor(nextDraft);
    }
  }

  function updateField(field, value) {
    setEditor((current) => ({ ...current, [field]: value }));
    setDirty(true);
    setMessage('');
  }

  async function startEdit() {
    if (dirty && !window.confirm('Discard unsaved changes to this draft?')) return;
    setBusy(true);
    setError('');
    try {
      const { data, error: requestError } = await supabase
        .rpc('open_admin_article_edit', { p_slug: articleSlug }).single();
      if (requestError) throw requestError;
      replaceEditor({
        ...emptyDraft,
        target_slug: data.slug,
        base_revision_id: data.edit_token,
        slug: data.slug,
        title: data.title,
        additional_markdown: data.content_markdown ?? '',
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function keepDraft(saved) {
    setEditor(saved);
    setDirty(false);
    setDrafts((previous) => [saved, ...(previous ?? []).filter((draft) => draft.id !== saved.id)]);
  }

  async function saveDraft(event) {
    event.preventDefault();
    const publish = event.nativeEvent.submitter?.value === 'publish';
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const { data: saved, error: saveError } = await supabase.rpc('save_admin_article_draft', {
        p_id: editor.id,
        p_target_slug: editor.target_slug,
        p_base_revision_id: editor.base_revision_id,
        p_slug: editor.slug,
        p_title: editor.title,
        p_description_markdown: editor.description_markdown,
        p_example_markdown: editor.example_markdown,
        p_additional_markdown: editor.additional_markdown,
      }).single();
      if (saveError) throw saveError;
      keepDraft(saved);
      setMessage('Private draft saved.');

      if (publish) {
        const { data: slug, error: publishError } = await supabase
          .rpc('publish_admin_article_draft', { p_id: saved.id });
        if (publishError) throw publishError;
        replaceEditor(emptyDraft);
        setDrafts((current) => current.filter((draft) => draft.id !== saved.id));
        setArticles((current) => [
          ...current.filter((article) => article.slug !== slug),
          { slug, revision: { title: saved.title } },
        ].sort((left, right) => left.slug.localeCompare(right.slug)));
        setMessage('Article published.');
        onPublished();
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function insertArticleLink() {
    const article = articles.find((item) => item.slug === linkSlug);
    const label = article.revision.title.replace(/[\\[\]]/g, '\\$&');
    const link = `[${label}](?${new URLSearchParams({ article: article.slug })})`;
    updateField('additional_markdown', [editor.additional_markdown.trimEnd(), link].filter(Boolean).join('\n\n'));
  }

  const isEdit = Boolean(editor.target_slug);
  const canPublish = editor.title.trim() && (isEdit
    ? editor.additional_markdown.trim()
    : /^[a-z0-9]+(-[a-z0-9]+)*$/.test(editor.slug.trim())
      && editor.description_markdown.trim() && editor.example_markdown.trim());

  return (
    <section aria-labelledby="admin-articles">
      <h2 id="admin-articles">Manage articles</h2>
      <button type="button" disabled={busy} onClick={() => openDraft(emptyDraft)}>New article</button>

      <p>
        <label htmlFor="edit-article">Published article</label>{' '}
        <select id="edit-article" value={articleSlug} onChange={(event) => setArticleSlug(event.target.value)}>
          <option value="">Choose an article</option>
          {articles.map(({ slug, revision }) => <option key={slug} value={slug}>{revision.title}</option>)}
        </select>{' '}
        <button type="button" disabled={busy || !articleSlug} onClick={startEdit}>Edit article</button>
      </p>
      {articleLoadError && <p role="alert">Could not load published articles: {articleLoadError}</p>}

      <h3>Your private drafts</h3>
      {!drafts && <p role="status">Loading drafts…</p>}
      {draftLoadError && <p role="alert">Could not load drafts: {draftLoadError}</p>}
      {drafts?.length === 0 && !draftLoadError && <p>No saved drafts yet.</p>}
      {drafts?.length > 0 && (
        <ul>
          {drafts.map((draft) => (
            <li key={draft.id}>
              <button type="button" disabled={busy} onClick={() => openDraft(draft)}>
                {draft.title || draft.slug || 'Untitled draft'}
              </button>{' '}
              {draft.target_slug && ` · Edit of ${draft.target_slug}`}
            </li>
          ))}
        </ul>
      )}

      <h3>{isEdit ? `Edit ${editor.target_slug}` : 'New article draft'}</h3>
      <form onSubmit={saveDraft}>
        <fieldset disabled={busy || !drafts}>
          <p>
            <label htmlFor="draft-title">Title</label><br />
            <input id="draft-title" maxLength={200} value={editor.title}
              onChange={(event) => updateField('title', event.target.value)} />
          </p>
          <p>
            <label htmlFor="draft-slug">Slug (lowercase words separated by hyphens)</label><br />
            <input id="draft-slug" maxLength={120} value={editor.slug} readOnly={Boolean(editor.target_slug)}
              onChange={(event) => updateField('slug', event.target.value)} />
          </p>
          {!isEdit && (
            <>
              <p>
                <label htmlFor="draft-description">Description (Markdown)</label><br />
                <textarea id="draft-description" rows={5} maxLength={20000} value={editor.description_markdown}
                  onChange={(event) => updateField('description_markdown', event.target.value)} />
              </p>
              <p>
                <label htmlFor="draft-example">Example (Markdown)</label><br />
                <textarea id="draft-example" rows={5} maxLength={20000} value={editor.example_markdown}
                  onChange={(event) => updateField('example_markdown', event.target.value)} />
              </p>
            </>
          )}
          <p>
            <label htmlFor="draft-additional">{isEdit ? 'Article Markdown' : 'Additional Markdown (optional)'}</label><br />
            <textarea id="draft-additional" rows={8} maxLength={100000} value={editor.additional_markdown}
              onChange={(event) => updateField('additional_markdown', event.target.value)} />
          </p>
          <p>
            <label htmlFor="draft-link">Link to a wiki article</label>{' '}
            <select id="draft-link" value={linkSlug} onChange={(event) => setLinkSlug(event.target.value)}>
              <option value="">Choose an article</option>
              {articles.map(({ slug, revision }) => <option key={slug} value={slug}>{revision.title}</option>)}
            </select>{' '}
            <button type="button" disabled={!linkSlug} onClick={insertArticleLink}>Insert article link</button>
          </p>
          <button type="submit" value="save">Save private draft</button>{' '}
          <button type="submit" value="publish" disabled={!canPublish}>Publish article</button>
          {!canPublish && <p>{isEdit ? 'Add a title and article Markdown to publish.' : 'Add a title, slug, description, and example to publish.'}</p>}
        </fieldset>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
      <section aria-labelledby="draft-preview">
        <h3 id="draft-preview">Markdown preview</h3>
        {editor.title && <h4>{editor.title}</h4>}
        <DraftMarkdown draft={editor} />
      </section>
    </section>
  );
}
