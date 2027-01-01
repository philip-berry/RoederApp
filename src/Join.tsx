import { useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { START } from './progress';
import { messageOf, supabase } from './supabase';

type Props = { today: string; user: User; onJoined: () => Promise<void>; onSignOut: () => void };

export function Join({ today, user, onJoined, onSignOut }: Props) {
  const [starting, setStarting] = useState(false);
  const [code, setCode] = useState('');
  const [family, setFamily] = useState('');
  const [first, setFirst] = useState<string>(user.user_metadata.first_name ?? '');
  const [last, setLast] = useState<string>(user.user_metadata.last_name ?? '');
  // Given when the account was created, except for accounts made before that was asked.
  const [askName] = useState(!first || !last);
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const me = {
      p_first_name: first,
      p_last_name: last,
      p_weight_lb: Number(weight),
      p_today: today,
    };
    const { error } = starting
      ? await supabase.rpc('create_family', { p_family_name: family, ...me })
      : await supabase.rpc('join_family', { p_code: code, ...me });
    if (error) setError(messageOf(error));
    else await onJoined();
    setBusy(false);
  }

  return (
    <main className="narrow">
      <p className="brand">Family Weigh-In</p>
      <p className="step">Step 2 of 2</p>
      <h1>{askName ? 'Welcome' : `Welcome, ${first}`}</h1>
      <p className="lede">Did someone give you a family code, or are you the first one here?</p>
      <div className="toggle choice" role="group" aria-label="Join or start a family">
        <button aria-pressed={!starting} onClick={() => setStarting(false)}>I have a code</button>
        <button aria-pressed={starting} onClick={() => setStarting(true)}>Start a new family</button>
      </div>
      <form onSubmit={submit}>
        {starting ? (
          <label key="name">
            Family name
            <input required maxLength={40} autoComplete="off" value={family} onChange={(e) => setFamily(e.target.value)} />
            <small>For example, The Smiths. You’ll get a code to share next.</small>
          </label>
        ) : (
          <label key="code">
            Family code
            <input required autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
            <small>Ask anyone who’s already in. It’s at the bottom of their Dashboard.</small>
          </label>
        )}
        {askName && (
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
          Today’s weight (lb)
          <input required type="number" inputMode="decimal" min={50} max={999} step={0.1} value={weight} onChange={(e) => setWeight(e.target.value)} />
          <small>
            {today < START
              ? 'Your family never sees it. Your January 1 weigh-in will be your official starting weight.'
              : 'Your starting point. Your family never sees it.'}
          </small>
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'One moment…' : starting ? 'Start our family' : 'Join family'}</button>
      </form>
      <div className="links">
        <button className="quiet" onClick={onSignOut}>Sign out</button>
      </div>
    </main>
  );
}
