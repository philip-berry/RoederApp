import { useState, type FormEvent } from 'react';
import { messageOf, supabase } from './supabase';

export function DeleteAccount({ email }: { email: string }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.rpc('delete_account');
    if (error) {
      setError(messageOf(error));
      setBusy(false);
      return;
    }
    window.location.hash = 'account-deleted';
    await supabase.auth.signOut({ scope: 'local' }); // the login is already gone from the server
  }

  return (
    <main className="narrow">
      <p className="brand">Family Weigh-In</p>
      <h1>Delete your account?</h1>
      <p className="sent">
        This permanently deletes <strong>{email}</strong> and all of its weigh-ins and notes, and takes you off your
        family’s Dashboard. It can’t be undone.
      </p>
      <form onSubmit={submit}>
        <label>
          Type DELETE to confirm
          <input required autoComplete="off" autoCapitalize="characters" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button className="danger" disabled={busy || typed.trim().toUpperCase() !== 'DELETE'}>
          {busy ? 'Deleting…' : 'Delete my account'}
        </button>
      </form>
      <div className="links">
        <a href="#dashboard">Keep my account</a>
      </div>
    </main>
  );
}
