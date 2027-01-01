import { useState, type FormEvent } from 'react';
import { messageOf, supabase } from './supabase';

type Props = { today: string; onJoined: () => Promise<void>; onSignOut: () => void };

export function Join({ today, onJoined, onSignOut }: Props) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [weight, setWeight] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.rpc('join_family', {
      p_code: code,
      p_display_name: name,
      p_weight_lb: Number(weight),
      p_today: today,
    });
    if (error) setError(messageOf(error));
    else await onJoined();
    setBusy(false);
  }

  return (
    <main className="narrow">
      <h1>Join the family</h1>
      <form onSubmit={submit}>
        <label>
          Family code
          <input required autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
          <small>Ask anyone who’s already in. It’s at the bottom of their Family page.</small>
        </label>
        <label>
          Your name
          <input required maxLength={40} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
          <small>This is what the family sees.</small>
        </label>
        <label>
          Today’s weight (lb)
          <input required type="number" inputMode="decimal" min={50} max={999} step={0.1} value={weight} onChange={(e) => setWeight(e.target.value)} />
          <small>Your starting point. Only you can see it.</small>
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'One moment…' : 'Start tracking'}</button>
      </form>
      <div className="links">
        <button className="quiet" onClick={onSignOut}>Sign out</button>
      </div>
    </main>
  );
}
