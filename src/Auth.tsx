import { useState, type FormEvent } from 'react';
import { linkError, messageOf, supabase } from './supabase';

type Mode = 'in' | 'up' | 'forgot';
const TITLE = { in: 'Sign in', up: 'Create your account', forgot: 'Reset your password' };
const ACTION = { in: 'Sign in', up: 'Create account', forgot: 'Email me a link' };

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(linkError && `${linkError}. Request a new link below.`);
  const [notice, setNotice] = useState('');

  const go = (m: Mode) => {
    setMode(m);
    setError('');
    setNotice('');
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) setNotice('Check your email for a link to confirm your account.');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setNotice('If that email has an account, a reset link is on its way.');
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="narrow">
      <p className="brand">Roeder Weigh-In</p>
      <h1>{TITLE[mode]}</h1>
      {mode !== 'forgot' && (
        <p className="lede">Your family sees the percentage you’ve lost. Your weight stays with you.</p>
      )}
      <form onSubmit={submit}>
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'forgot' && (
          <label>
            Password
            <input
              type="password"
              autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
              minLength={mode === 'up' ? 8 : undefined}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {mode === 'up' && <small>At least 8 characters.</small>}
          </label>
        )}
        {error && <p role="alert" className="error">{error}</p>}
        {notice && <p role="status" className="notice">{notice}</p>}
        <button className="primary" disabled={busy}>{busy ? 'One moment…' : ACTION[mode]}</button>
      </form>
      <div className="links">
        {mode === 'in' ? (
          <>
            <button className="quiet" onClick={() => go('up')}>Create an account</button>
            <button className="quiet" onClick={() => go('forgot')}>Forgot password?</button>
          </>
        ) : (
          <button className="quiet" onClick={() => go('in')}>Back to sign in</button>
        )}
      </div>
    </main>
  );
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(messageOf(error));
    else onDone();
  }

  return (
    <main className="narrow">
      <h1>Choose a new password</h1>
      <form onSubmit={submit}>
        <label>
          New password
          <input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <small>At least 8 characters.</small>
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}>Save password</button>
      </form>
    </main>
  );
}
