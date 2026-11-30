import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import { supabase } from './supabaseClient';

const dateFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

export default function ArticleHistory({ slug }) {
  const [revisions, setRevisions] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        const { data, error } = await supabase.rpc('get_public_article_history', {
          p_slug: slug,
        });
        if (error) throw error;
        if (active) setRevisions(data ?? []);
      } catch {
        if (active) setErrorMessage('Could not load article history.');
      }
    }

    loadHistory();
    return () => { active = false; };
  }, [slug]);

  if (errorMessage) return <p role="alert">{errorMessage}</p>;
  if (!revisions) return <p role="status">Loading article history…</p>;
  if (revisions.length === 0) return <p>No published revisions found.</p>;

  const authors = [...new Set(revisions.map((revision) => revision.author_username).filter(Boolean))];
  const firstPublishedAt = revisions[0].first_published_at;

  return (
    <section aria-labelledby="article-history">
      <h3 id="article-history">Article history</h3>
      {firstPublishedAt && (
        <p>
          First published{' '}
          <time dateTime={firstPublishedAt}>{dateFormat.format(new Date(firstPublishedAt))}</time>
        </p>
      )}
      <p>Contributors: {authors.length > 0 ? authors.join(', ') : 'Unavailable'}</p>

      <ol>
        {revisions.map((revision) => (
          <li key={revision.revision_id}>
            <details>
              <summary>
                {revision.title} · {revision.author_username || 'Unknown contributor'} ·{' '}
                <time dateTime={revision.revision_at}>
                  {dateFormat.format(new Date(revision.revision_at))}
                </time>
                {revision.is_current && ' · Current version'}
              </summary>
              <Markdown skipHtml remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                {revision.content_markdown}
              </Markdown>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}
