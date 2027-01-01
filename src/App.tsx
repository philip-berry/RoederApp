import { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { AuthScreen, NewPassword } from './Auth';
import { Family } from './Family';
import { Join } from './Join';
import { Mine } from './Mine';
import { toDay, weighInDue, type CheckIn } from './progress';
import { configured, loadCheckIns, loadProfile, messageOf, supabase, type Profile } from './supabase';

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) {
    return (
      <main className="narrow">
        <h1>Almost there</h1>
        <p>
          This app isn’t connected to Supabase yet. Copy <code>.env.example</code> to{' '}
          <code>.env.local</code>, fill in both values, and restart.
        </p>
      </main>
    );
  }
  if (session === undefined) return <p className="loading">Loading…</p>;
  if (!session) return <AuthScreen />;
  if (recovering) return <NewPassword onDone={() => setRecovering(false)} />;
  // Keyed by user so one person's data never lingers for the next on a shared device.
  return <Member key={session.user.id} user={session.user} />;
}

function Member({ user }: { user: User }) {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [tab, setTab] = useState<'family' | 'mine'>('family');
  const [error, setError] = useState('');
  const [today, setToday] = useState(() => toDay(new Date()));

  const load = useCallback(async (openDueWeighIn = false) => {
    try {
      const p = await loadProfile();
      const list = p ? await loadCheckIns() : [];
      setCheckIns(list);
      if (p && openDueWeighIn && weighInDue(toDay(new Date()), p.start_date, list)) setTab('mine');
      setProfile(p);
      setError('');
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  useEffect(() => void load(true), [load]);

  // A phone can keep the page open overnight; pick up the new day on return.
  useEffect(() => {
    const check = () => setToday(toDay(new Date()));
    document.addEventListener('visibilitychange', check);
    const timer = setInterval(check, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', check);
      clearInterval(timer);
    };
  }, []);

  const signOut = () => void supabase.auth.signOut({ scope: 'local' });

  if (error && !profile) {
    return (
      <main className="narrow">
        <p role="alert" className="error">{error}</p>
        <button onClick={() => void load(true)}>Try again</button>
        <button className="quiet" onClick={signOut}>Sign out</button>
      </main>
    );
  }
  if (profile === undefined) return <p className="loading">Loading…</p>;
  if (profile === null) return <Join today={today} user={user} onJoined={() => load()} onSignOut={signOut} />;

  const due = weighInDue(today, profile.start_date, checkIns);

  return (
    <>
      <header className="bar">
        <span className="brand">Roeder Weigh-In</span>
        <nav aria-label="Main">
          <button aria-current={tab === 'family' ? 'page' : undefined} onClick={() => setTab('family')}>
            Dashboard
          </button>
          <button aria-current={tab === 'mine' ? 'page' : undefined} onClick={() => setTab('mine')}>
            Tracking
          </button>
        </nav>
        <button className="quiet" onClick={signOut}>Sign out</button>
      </header>
      <main>
        {error && <p role="alert" className="error">{error}</p>}
        {tab === 'family' ? (
          <Family today={today} due={due} onWeighIn={() => setTab('mine')} />
        ) : (
          <Mine key={today} today={today} profile={profile} checkIns={checkIns} due={due} onSaved={() => load()} />
        )}
      </main>
    </>
  );
}
