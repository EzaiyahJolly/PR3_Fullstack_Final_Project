import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';

const statusLabels = {
  pending: 'Pending review',
  approved: 'Approved',
  declined: 'Declined',
};

export default function ContributorApplications({ userId, role, onRefreshProfile }) {
  const isAdministrator = role === 'administrator';
  const [applications, setApplications] = useState(null);
  const [motivation, setMotivation] = useState('');
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadApplications() {
      const query = supabase
        .from('contributor_applications')
        .select('id, applicant_username, motivation, status')
        .order('submitted_at', { ascending: !isAdministrator });
      const { data, error } = await (isAdministrator
        ? query.eq('status', 'pending')
        : query.eq('applicant_id', userId).limit(1));

      if (cancelled) return;
      setLoadError(error?.message ?? '');
      setApplications(data);
    }

    loadApplications();
    return () => { cancelled = true; };
  }, [isAdministrator, userId, refresh]);

  function refreshApplications() {
    setApplications(null);
    setLoadError('');
    setRefresh((value) => value + 1);
  }

  async function submitApplication(event) {
    event.preventDefault();
    setBusy(true);
    setActionError('');
    try {
      const { error } = await supabase.rpc('submit_contributor_application', {
        p_motivation: motivation.trim(),
      });
      if (error) setActionError(error.message);
      else setMotivation('');
    } finally {
      refreshApplications();
      setBusy(false);
    }
  }

  async function reviewApplication(id, decision) {
    setBusy(true);
    setActionError('');
    try {
      const { error } = await supabase.rpc('review_contributor_application', {
        p_application_id: id,
        p_decision: decision,
      });
      if (error) setActionError(error.message);
    } finally {
      refreshApplications();
      setBusy(false);
    }
  }

  const latest = applications?.[0];
  return (
    <section aria-labelledby="contributor-applications">
      <h2 id="contributor-applications">
        {isAdministrator ? 'Pending contributor applications' : 'Contributor application'}
      </h2>
      <button type="button" disabled={busy} onClick={() => {
        setActionError('');
        refreshApplications();
        onRefreshProfile();
      }}>
        Refresh applications
      </button>

      {loadError && <p role="alert">Could not load applications: {loadError}</p>}
      {actionError && <p role="alert">{actionError}</p>}
      {!applications && !loadError && <p role="status">Loading applications…</p>}

      {isAdministrator && applications && (
        applications.length === 0 ? <p>No pending applications.</p> : (
          <ul>
            {applications.map((application) => (
              <li key={application.id}>
                <h3>{application.applicant_username}</h3>
                <p>{application.motivation}</p>
                <button type="button" disabled={busy} onClick={() => reviewApplication(application.id, 'approved')}>
                  Approve
                </button>{' '}
                <button type="button" disabled={busy} onClick={() => reviewApplication(application.id, 'declined')}>
                  Decline
                </button>
              </li>
            ))}
          </ul>
        )
      )}

      {!isAdministrator && applications && (
        <>
          {latest && <p role="status">Application status: {statusLabels[latest.status]}</p>}
          {role === 'viewer' && latest?.status !== 'pending' && (
            <form onSubmit={submitApplication}>
              <label htmlFor="contributor-motivation">Why would you like to contribute?</label>
              <br />
              <textarea
                id="contributor-motivation"
                value={motivation}
                onChange={(event) => setMotivation(event.target.value)}
                maxLength={1000}
                required
              />
              <br />
              <button type="submit" disabled={busy || !motivation.trim()}>Submit application</button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
