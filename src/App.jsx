import { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import WikiHome from './WikiHome';
import ContributorApplications from './ContributorApplications';
import ContributorDrafts from './ContributorDrafts';
import RevisionReview from './RevisionReview';

function AccountProfile({ userId, onPublished }) {
  const [profile, setProfile] = useState(null);
  const [profileRefresh, setProfileRefresh] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      const { data, error } = await supabase
        .from('profiles')
        .select('username, role')
        .eq('id', userId)
        .single();

      if (cancelled) return;

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      setErrorMessage('');
      setProfile(data);
    }

    loadProfile();

    return () => {
      cancelled = true;
    };
  }, [userId, profileRefresh]);

  if (errorMessage) {
    return <p role="alert">Could not load your profile: {errorMessage}</p>;
  }

  if (!profile) {
    return <p role="status">Loading profile…</p>;
  }

  return (
    <>
      <p>Signed in as {profile.username}</p>
      <p>Role: {profile.role}</p>
      <ContributorApplications
        userId={userId}
        role={profile.role}
        onRefreshProfile={() => setProfileRefresh((value) => value + 1)}
      />
      {profile.role === 'contributor' && <ContributorDrafts userId={userId} />}
      {['contributor', 'administrator'].includes(profile.role) && (
        <RevisionReview isAdministrator={profile.role === 'administrator'} onPublished={onPublished} />
      )}
    </>
  );
}

export default function App() {
  const [wikiVersion, setWikiVersion] = useState(0);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [session, setSession] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [isSigningUp, setIsSigningUp] = useState(false);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, currentSession) => {
        setSession(currentSession);
        if (currentSession) {
          setIsSigningUp(false);
        }
        setCheckingSession(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  async function handleSignUp(event) {
    event.preventDefault();

    const cleanedUsername = username.trim();

    if (cleanedUsername.length < 3 || cleanedUsername.length > 30) {
      setMessage('Username must contain 3–30 characters.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            username: cleanedUsername,
          },
        },
      });

      if (error) {
        throw error;
      }

      setPassword('');
      setMessage(
        data.session
          ? 'Registration complete. You are signed in.'
          : 'Signup request accepted. Check your email for confirmation.'
      );
    } catch (error) {
      console.error('Signup failed:', error);
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }
  async function handleSignIn(event) {
    event.preventDefault();
    setLoading(true);
    setMessage('');

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        throw error;
      }

      setPassword('');
      setMessage('You are signed in.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setLoading(true);
    setMessage('');

    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });

      if (error) {
        throw error;
      }

      setMessage('You signed out.');
    } catch (error) {
      setMessage(`Sign-out reported an error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <h1>Data Science Wiki</h1>
      <WikiHome key={wikiVersion} />

      {checkingSession && <p>Checking session…</p>}

      {session && (
        <section>
          <AccountProfile
            key={session.user.id}
            userId={session.user.id}
            onPublished={() => setWikiVersion((version) => version + 1)}
          />
          <button type="button" onClick={handleSignOut} disabled={loading}>
            {loading ? 'Signing out…' : 'Sign out'}
          </button>
        </section>
      )}

      {!checkingSession && !session && (
        <>
          <h2>{isSigningUp ? 'Create an account' : 'Log in'}</h2>

          <form onSubmit={isSigningUp ? handleSignUp : handleSignIn}>
            {isSigningUp && (
              <p>
                <label htmlFor="username">Username</label>
                <br />
                <input
                  id="username"
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  minLength={3}
                  maxLength={30}
                  required
                />
              </p>
            )}

            <p>
              <label htmlFor="email">Email</label>
              <br />
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </p>

            <p>
              <label htmlFor="password">Password</label>
              <br />
              <input
                id="password"
                type="password"
                autoComplete={isSigningUp ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={isSigningUp ? 8 : undefined}
                required
              />
            </p>

            <button type="submit" disabled={loading}>
              {isSigningUp ? 'Create account' : 'Log in'}
            </button>
          </form>

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setIsSigningUp(!isSigningUp);
              setPassword('');
              setMessage('');
            }}
          >
            {isSigningUp ? 'Back to login' : 'Create an account'}
          </button>
        </>
      )}
      <p role="status">{message}</p>
    </main>
  );
}