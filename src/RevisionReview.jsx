import { useEffect, useState } from 'react';
import DraftMarkdown from './DraftMarkdown';
import { supabase } from './supabaseClient';

export default function RevisionReview({ isAdministrator, onPublished }) {
  const [submissions, setSubmissions] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    async function loadSubmissions() {
      const { data, error } = await supabase.from('contributor_drafts')
        .select('id, slug, target_slug, title, submitted_by_username, description_markdown, example_markdown, additional_markdown')
        .not('submitted_at', 'is', null)
        .is('review_decision', null)
        .order('submitted_at');
      if (!active) return;
      setSubmissions(data);
      setLoadError(error?.message ?? '');
    }
    loadSubmissions();
    return () => { active = false; };
  }, [refresh]);

  async function decide(submission, decision) {
    setBusy(true);
    setReviewError('');
    setMessage('');
    try {
      const { error } = await supabase.rpc('review_contributor_revision', {
        p_draft_id: submission.id,
        p_decision: decision,
      });
      if (error) {
        setReviewError(error.message);
        return;
      }
      setSubmissions((current) => current.filter((item) => item.id !== submission.id));
      setMessage(decision === 'approved' ? 'Revision approved and published.' : 'Submission declined.');
      if (decision === 'approved') onPublished();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="revision-review">
      <h2 id="revision-review">Submitted revisions</h2>
      <button type="button" disabled={busy} onClick={() => {
        setSubmissions(null);
        setLoadError('');
        setReviewError('');
        setMessage('');
        setRefresh((value) => value + 1);
      }}>Refresh queue</button>

      {loadError && <p role="alert">Could not load submitted revisions: {loadError}</p>}
      {reviewError && <p role="alert">{reviewError}</p>}
      {message && <p role="status">{message}</p>}
      {!submissions && !loadError && <p role="status">Loading submissions…</p>}
      {submissions?.length === 0 && <p>No pending revisions.</p>}
      {submissions?.map((submission) => (
        <details key={submission.id}>
          <summary>
            {submission.title} · {submission.target_slug ? 'Edit proposal' : 'New article'}
            {submission.submitted_by_username && ` · ${submission.submitted_by_username}`}
          </summary>
          {submission.target_slug && (
            <p>
              <a href={`?${new URLSearchParams({ article: submission.target_slug })}`} target="_blank" rel="noreferrer">
                Open current published version
              </a>
            </p>
          )}
          <DraftMarkdown draft={submission} />
          {isAdministrator && (
            <p>
              <button type="button" disabled={busy} onClick={() => decide(submission, 'approved')}>
                Approve and publish
              </button>{' '}
              <button type="button" disabled={busy} onClick={() => decide(submission, 'declined')}>
                Decline
              </button>
            </p>
          )}
        </details>
      ))}
    </section>
  );
}
