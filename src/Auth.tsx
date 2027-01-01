import { useState, type FormEvent } from 'react';
import { Pitch, Steps } from './Home';
import { linkError, messageOf, supabase } from './supabase';

type Mode = 'in' | 'up' | 'forgot';
type Sent = 'confirm' | 'reset';
const TITLE = { in: 'Sign in', up: 'Create your account', forgot: 'Reset your password' };
const ACTION = { in: 'Sign in', up: 'Continue', forgot: 'Email me a link' };

const codeOf = (e: unknown) => (e as { code?: string } | null)?.code;

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('in');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(linkError && `${linkError}. Sign in, or request a new link below.`);
  const [sent, setSent] = useState<Sent | null>(null);

  const go = (m: Mode) => {
    setMode(m);
    setError('');
    setSent(null);
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (codeOf(error) === 'email_not_confirmed') setSent('confirm');
        else if (error) throw error;
      } else if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { first_name: first.trim(), last_name: last.trim() },
          },
        });
        // Supabase answers a taken email with a decoy user that has no identities, and sends nothing.
        if (codeOf(error) === 'user_already_exists' || data.user?.identities?.length === 0) {
          setMode('in');
          setError('That email already has an account. Sign in, or reset your password.');
        } else if (error) throw error;
        else if (!data.session) setSent('confirm');
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setSent('reset');
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <CheckEmail kind={sent} email={email} onBack={() => go(sent === 'reset' ? 'forgot' : 'up')} onSignIn={() => go('in')} />;

  const Title = mode === 'in' ? 'h2' : 'h1'; // the home page has its own h1
  const panel = (
    <>
      {mode === 'up' && <p className="step">Step 1 of 2</p>}
      <Title>{TITLE[mode]}</Title>
      {mode === 'up' && (
        <p className="lede">Next, you’ll start a family or join yours with its code.</p>
      )}
      <form key={mode} onSubmit={submit}>
        {mode === 'up' && (
          <div className="pair">
            <label>
              First name
              <input required maxLength={40} autoComplete="given-name" value={first} onChange={(e) => setFirst(e.target.value)} />
            </label>
            <label>
              Last name
              <input required maxLength={40} autoComplete="family-name" value={last} onChange={(e) => setLast(e.target.value)} />
            </label>
          </div>
        )}
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        {mode !== 'forgot' && <Password isNew={mode === 'up'} label="Password" value={password} onChange={setPassword} />}
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'One moment…' : ACTION[mode]}</button>
      </form>
      {mode === 'up' && (
        <p className="lede"><a href="#privacy" target="_blank">How we handle your data</a>, including who can see your weight.</p>
      )}
      {mode === 'in' ? (
        <>
          <div className="links">
            <button className="quiet" onClick={() => go('forgot')}>Forgot password?</button>
          </div>
          <div className="alt">
            <p>New here? Start your own family, or join one.</p>
            <button onClick={() => go('up')}>Create an account</button>
          </div>
        </>
      ) : (
        <div className="links">
          <button className="quiet" onClick={() => go('in')}>
            {mode === 'up' ? 'Already have an account? Sign in' : 'Back to sign in'}
          </button>
        </div>
      )}
    </>
  );

  if (mode !== 'in') {
    return (
      <main className="narrow">
        <p className="brand">Family Weigh-In</p>
        {panel}
      </main>
    );
  }
  return (
    <main className="home">
      <Pitch />
      <section className="panel" aria-label="Sign in">{panel}</section>
      <Steps />
    </main>
  );
}

type CheckEmailProps = { kind: Sent; email: string; onBack: () => void; onSignIn: () => void };

function CheckEmail({ kind, email, onBack, onSignIn }: CheckEmailProps) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  async function resend() {
    setBusy(true);
    setStatus('');
    setError('');
    const options = { emailRedirectTo: window.location.origin };
    const { error } =
      kind === 'confirm'
        ? await supabase.auth.resend({ type: 'signup', email, options })
        : await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setBusy(false);
    if (error) setError(messageOf(error));
    else setStatus('✓ Sent again');
  }

  return (
    <main className="narrow">
      <p className="brand">Family Weigh-In</p>
      <h1>Check your email</h1>
      <p className="sent">
        {kind === 'confirm' ? (
          <>We sent a link to <strong>{email}</strong>. Open it to confirm your email and finish setting up.</>
        ) : (
          <>If <strong>{email}</strong> has an account, a link to choose a new password is on its way.</>
        )}
      </p>
      <p className="lede">It can take a minute. If you don’t see it, look in your spam folder.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="row sent">
        <button onClick={() => void resend()} disabled={busy}>{busy ? 'Sending…' : 'Send it again'}</button>
        {status && <span role="status">{status}</span>}
      </div>
      <div className="links">
        <button className="quiet" onClick={onBack}>Use a different email</button>
        <button className="quiet" onClick={onSignIn}>Back to sign in</button>
      </div>
    </main>
  );
}

type PasswordProps = { isNew: boolean; label: string; value: string; onChange: (v: string) => void };

function Password({ isNew, label, value, onChange }: PasswordProps) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor="password">{label}</label>
      <div className="reveal">
        <input
          id="password"
          type={shown ? 'text' : 'password'}
          autoComplete={isNew ? 'new-password' : 'current-password'}
          minLength={isNew ? 8 : undefined}
          aria-describedby={isNew ? 'password-hint' : undefined}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button type="button" className="quiet" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)}>
          {shown ? 'Hide' : 'Show'}
        </button>
      </div>
      {isNew && <small id="password-hint">At least 8 characters.</small>}
    </div>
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
      <p className="brand">Family Weigh-In</p>
      <h1>Choose a new password</h1>
      <form onSubmit={submit}>
        <Password isNew label="New password" value={password} onChange={setPassword} />
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}>Save password</button>
      </form>
    </main>
  );
}
