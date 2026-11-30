import { useEffect, useRef, useState } from 'react';
import { supabase } from './supabaseClient';

export default function AuthDialog({ mode, onModeChange, onDismiss }) {
  const dialog = useRef(null);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const signingUp = mode === 'signup';

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event) {
    event.preventDefault();
    const cleanedUsername = username.trim();
    if (signingUp && (cleanedUsername.length < 3 || cleanedUsername.length > 30)) {
      setError('Username must contain 3–30 characters.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const credentials = { email: email.trim(), password };
      const { data, error: authError } = signingUp
        ? await supabase.auth.signUp({ ...credentials, options: { data: { username: cleanedUsername } } })
        : await supabase.auth.signInWithPassword(credentials);
      if (authError) throw authError;
      if (data.session) onDismiss();
      else {
        setPassword('');
        setMessage('Check your email for a confirmation link.');
      }
    } catch (authError) {
      setError(authError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="auth-dialog"
      aria-labelledby="auth-heading"
      onCancel={(event) => { event.preventDefault(); onDismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onDismiss(); }}
    >
      <div className="dialog-body">
        <button type="button" className="dialog-close" aria-label="Close" onClick={onDismiss}>×</button>
        <h2 id="auth-heading">{signingUp ? 'Create an account' : 'Sign in'}</h2>
        <form onSubmit={submit}>
          {signingUp && (
            <label>
              Username
              <input name="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} minLength={3} maxLength={30} required />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete={signingUp ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} minLength={signingUp ? 8 : undefined} required />
          </label>
          <button className="button-primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : signingUp ? 'Sign up' : 'Sign in'}
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        <button type="button" className="text-button" disabled={busy} onClick={() => {
          setPassword('');
          setError('');
          setMessage('');
          onModeChange(signingUp ? 'signin' : 'signup');
        }}>{signingUp ? 'Already have an account? Sign in' : 'Need an account? Sign up'}</button>
      </div>
    </dialog>
  );
}
