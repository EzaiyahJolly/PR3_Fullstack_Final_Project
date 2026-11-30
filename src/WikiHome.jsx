import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import { supabase } from './supabaseClient';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

const slug = new URLSearchParams(window.location.search).get('article');

export default function WikiHome() {
  const [articles, setArticles] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    async function loadArticles() {
      const revisionFields = slug ? 'title, content_markdown' : 'title';
      const query = supabase.from('articles').select(
        `slug, revision:article_revisions!articles_published_revision_fk!inner(${revisionFields})`,
      );
      const { data, error } = await (slug ? query.eq('slug', slug) : query.order('slug'));
      if (!active) return;
      if (error) setErrorMessage(error.message);
      else setArticles(data);
    }
    loadArticles();
    return () => { active = false; };
  }, []);

  if (slug) {
    const article = articles?.[0];
    return (
      <>
        <a className="back-link" href="./">← All articles</a>
        {errorMessage && <p role="alert">Could not load article: {errorMessage}</p>}
        {!articles && !errorMessage && <p role="status">Loading article…</p>}
        {articles && !article && <p>Article not found.</p>}
        {article && (
          <article className="article-page">
            <h1>{article.revision.title}</h1>
            <div className="prose">
              <Markdown skipHtml remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                {article.revision.content_markdown}
              </Markdown>
            </div>
          </article>
        )}
      </>
    );
  }

  const visibleArticles = articles?.filter((article) =>
    article.revision.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <section className="wiki-hero" aria-labelledby="wiki-title">
        <div className="hero-copy">
          <h1 id="wiki-title">Data Science <span>Wiki</span></h1>
          <p>Explore data science concepts through clear explanations and worked examples.</p>
          <a className="button-primary" href="#articles">Browse articles <span aria-hidden="true">↓</span></a>
        </div>
        <div className="hero-plot" aria-hidden="true">
          <i /><i /><i /><i /><i /><i /><i />
        </div>
      </section>
      <section className="library" id="articles" aria-labelledby="library-heading">
        <div className="library-bar">
          <div>
            <h2 id="library-heading">Articles</h2>
            {articles && <p>{articles.length} published {articles.length === 1 ? 'article' : 'articles'}</p>}
          </div>
          <label className="article-search">
            <span className="visually-hidden">Search articles</span>
            <input type="search" placeholder="Search articles…" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
        </div>
        {errorMessage && <p role="alert">Could not load articles: {errorMessage}</p>}
        {!articles && !errorMessage && <p role="status">Loading articles…</p>}
        {articles?.length === 0 && <p>No articles have been published yet.</p>}
        {articles?.length > 0 && visibleArticles.length === 0 && <p>No articles match your search.</p>}
        {visibleArticles?.length > 0 && (
          <ul className="article-grid">
            {visibleArticles.map(({ slug: articleSlug, revision }) => (
              <li key={articleSlug}>
                <a href={`?${new URLSearchParams({ article: articleSlug })}`}>
                  <span>{revision.title}</span><span className="card-arrow" aria-hidden="true">↗</span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
