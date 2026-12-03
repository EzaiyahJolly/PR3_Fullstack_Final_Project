import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';
import WikiHome from './WikiHome';
import AuthDialog from './AuthDialog';
import ContributorApplications from './ContributorApplications';
import ContributorDrafts from './ContributorDrafts';
import RevisionReview from './RevisionReview';

const page = new URLSearchParams(window.location.search).get('page');
const pages = {
  editor: 'Markdown editor',
  admin: 'Admin hub',
  account: 'Contributor access',
  reviews: 'Review queue',
};

function Header({ profile, signedIn, checkingSession, signingOut, openAuth, signOut }) {
  const initials = Array.from(profile?.username ?? '').slice(0, 2).join('').toUpperCase();

  return (
    <header className="site-header">
      <div className="header-inner">
        <a className="brand" href="./" aria-label="DSciWiki home">
          <img src={`${import.meta.env.BASE_URL}dsciwiki-logo.png`} alt="" width="44" height="44" />
          <span>DSci<span>Wiki</span></span>
        </a>
        <nav className="site-nav" aria-label="Main navigation">
          <a href="./" aria-current={!Object.hasOwn(pages, page) ? 'page' : undefined}>Articles</a>
          {['viewer', 'contributor'].includes(profile?.role) && <a href="?page=account" aria-current={page === 'account' ? 'page' : undefined}>Contributor access</a>}
          {['contributor', 'administrator'].includes(profile?.role) && (
            <a href="?page=editor" aria-current={page === 'editor' ? 'page' : undefined}>Markdown editor</a>
          )}
          {profile?.role === 'contributor' && (
            <a href="?page=reviews" aria-current={page === 'reviews' ? 'page' : undefined}>Review queue</a>
          )}
          {profile?.role === 'administrator' && <a href="?page=admin" aria-current={page === 'admin' ? 'page' : undefined}>Admin hub</a>}
        </nav>
        <div className="header-account">
          {signedIn ? (
            <>
              {profile && (
                <span className="avatar-wrap" tabIndex={0} aria-label={profile.username} aria-describedby="username-tooltip">
                  <span className="avatar" aria-hidden="true">{initials}</span>
                  <span className="username-tooltip" id="username-tooltip" role="tooltip">{profile.username}</span>
                </span>
              )}
              <button type="button" className="header-secondary" onClick={signOut} disabled={signingOut}>
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </>
          ) : !checkingSession && (
            <>
              <button type="button" className="header-secondary" onClick={() => openAuth('signin')}>Sign in</button>
              <button type="button" className="header-primary" onClick={() => openAuth('signup')}>Sign up</button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export default function App() {
  const [wikiVersion, setWikiVersion] = useState(0);
  const [session, setSession] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [account, setAccount] = useState(null);
  const [profileRefresh, setProfileRefresh] = useState(0);
  const [authMode, setAuthMode] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  const [message, setMessage] = useState('');
  const userId = session?.user.id;
  const profile = userId && account?.userId === userId ? account.profile : null;
  const profileError = userId && account?.userId === userId ? account.error : '';

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      setCheckingSession(false);
      if (currentSession) setAuthMode(null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    async function getProfile() {
      const { data, error } = await supabase.from('profiles').select('username, role').eq('id', userId).single();
      if (active) setAccount({ userId, profile: data, error: error?.message });
    }
    getProfile();
    return () => { active = false; };
  }, [userId, profileRefresh]);

  async function signOut() {
    setSigningOut(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      setMessage(error ? `Could not sign out: ${error.message}` : 'You signed out.');
      if (!error) setAccount(null);
    } finally {
      setSigningOut(false);
    }
  }

  function openAuth(mode) {
    setMessage('');
    setAuthMode(mode);
  }

  function refreshProfile() {
    setProfileRefresh((value) => value + 1);
  }

  function published() {
    setWikiVersion((version) => version + 1);
  }

  let workspace = null;
  if (page === 'admin' && profile?.role === 'administrator') {
    workspace = (
      <div className="hub-grid">
        <RevisionReview isAdministrator onPublished={published} />
        <ContributorApplications userId={userId} role={profile.role} onRefreshProfile={refreshProfile} />
      </div>
    );
  } else if (page === 'editor' && ['contributor', 'administrator'].includes(profile?.role)) {
    workspace = <ContributorDrafts userId={userId} isAdministrator={profile.role === 'administrator'} />;
  } else if (page === 'reviews' && profile?.role === 'contributor') {
    workspace = <div className="hub-grid"><RevisionReview onPublished={published} /></div>;
  } else if (page === 'account' && profile && profile.role !== 'administrator') {
    workspace = (
      <div className="hub-grid">
        <ContributorApplications
          userId={userId}
          role={profile.role}
          onRefreshProfile={refreshProfile}
        />
      </div>
    );
  }

  return (
    <>
      <Header {...{ profile, signedIn: Boolean(session), checkingSession, signingOut, openAuth, signOut }} />
      <main className="main-shell" id="main-content">
        {message && <p className="notice" role="status">{message}</p>}
        {profileError && <p className="notice" role="alert">Could not load your profile: {profileError}</p>}
        {Object.hasOwn(pages, page) ? (
          <>
            <div className="page-heading">
              <a className="back-link" href="./">← All articles</a>
              <h1>{pages[page]}</h1>
            </div>
            {workspace ?? (checkingSession || (session && !profile && !profileError)
              ? <p role="status">Loading account…</p>
              : session
                ? <p>You don’t have access to this page.</p>
                : <button type="button" className="button-primary" onClick={() => openAuth('signin')}>Sign in to continue</button>)}
          </>
        ) : <WikiHome key={wikiVersion} />}
      </main>
      {authMode && (
        <AuthDialog mode={authMode} onModeChange={setAuthMode} onDismiss={() => setAuthMode(null)} />
      )}
    </>
  );
}
