import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import { supabase } from './supabaseClient';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import ArticleHistory from './ArticleHistory';

export default function WikiHome() {
  const slug = new URLSearchParams(window.location.search).get('article');
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadArticles() {
      const revisionFields = slug ? 'title, content_markdown' : 'title';

      let query = supabase.from('articles').select(`
        slug,
        revision:article_revisions!articles_published_revision_fk!inner(
          ${revisionFields}
        )
      `);

      if (slug) {
        query = query.eq('slug', slug);
      } else {
        query = query.order('slug');
      }

      const { data, error } = await query;

      if (cancelled) return;

      if (error) {
        setErrorMessage(error.message);
      } else {
        setArticles(data);
      }

      setLoading(false);
    }

    loadArticles();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) return <p role="status">Loading articles…</p>;

  if (errorMessage) {
    return <p role="alert">Could not load articles: {errorMessage}</p>;
  }

  if (slug) {
    const article = articles[0];

    return (
      <section>
        <p><a href="?">All articles</a></p>

        {article ? (
          <article>
            <h2>{article.revision.title}</h2>
            <Markdown skipHtml remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>{article.revision.content_markdown}</Markdown>
            <ArticleHistory key={slug} slug={slug} />
          </article>
        ) : (
          <p>Article not found.</p>
        )}
      </section>
    );
  }

  return (
    <section>
      <h2>Browse articles</h2>
      {articles.length === 0 ? (
        <p>No articles have been published yet.</p>
      ) : (
        <ul style={{ listStyle: 'none', paddingInlineStart: 0 }}>
          {articles.map(({ slug, revision }) => (
            <li key={slug}>
              <a href={`?article=${encodeURIComponent(slug)}`}>
                {revision.title}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
