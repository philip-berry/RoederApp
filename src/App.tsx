import { useCallback, useEffect, useState } from 'react';
import { Header, type Tab } from './Header';
import type { Session, User } from '@supabase/supabase-js';
import { AuthScreen, NewPassword } from './Auth';
import { DeleteAccount } from './DeleteAccount';
import { Family } from './Family';
import { Footer } from './Footer';
import { Join } from './Join';
import { Mine } from './Mine';
import { Privacy } from './Privacy';
import { toDay, weighInDue, type CheckIn } from './progress';
import {
  configured, loadCheckIns, loadFamily, loadFamilyName, loadProfile, messageOf, supabase, type FamilyRow, type Profile,
} from './supabase';

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);
  const hash = useHash();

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
  if (hash === '#privacy') return <Privacy />;
  if (session === undefined) return <p className="loading">Loading…</p>;
  if (!session) {
    return (
      <>
        {hash === '#account-deleted' && <p role="status" className="notice">✓ Your account and everything in it has been deleted.</p>}
        <AuthScreen />
        <Footer />
      </>
    );
  }
  if (recovering) return <NewPassword onDone={() => setRecovering(false)} />;
  if (hash === '#delete-account') return <DeleteAccount email={session.user.email ?? 'your account'} />;
  // Keyed by user so one person's data never lingers for the next on a shared device.
  return (
    <>
      <Member key={session.user.id} user={session.user} />
      <Footer signedIn />
    </>
  );
}

function Member({ user }: { user: User }) {
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [familyName, setFamilyName] = useState('');
  const [family, setFamily] = useState<FamilyRow[] | null>(null);
  const [tab, setTab] = useTab();
  const [error, setError] = useState('');
  const [today, setToday] = useState(() => toDay(new Date()));

  const load = useCallback(async (openDueWeighIn = false) => {
    try {
      const p = await loadProfile();
      const list = p ? await loadCheckIns() : [];
      setCheckIns(list);
      if (p && openDueWeighIn && weighInDue(toDay(new Date()), p.start_date, list)) setTab('tracking');
      setProfile(p);
      if (p) {
        const [rows, name] = await Promise.all([loadFamily(toDay(new Date())), loadFamilyName()]);
        setFamily(rows);
        setFamilyName(name);
      }
      setError('');
    } catch (e) {
      setError(messageOf(e));
    }
  }, [setTab]);

  useEffect(() => void load(true), [load]);

  // A phone can keep the page open overnight; pick up the new day on return.
  useEffect(() => {
    const check = () => setToday(toDay(new Date()));
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      check();
      void load(); // others may have checked in since
    };
    document.addEventListener('visibilitychange', onReturn);
    const timer = setInterval(check, 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      clearInterval(timer);
    };
  }, [load]);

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
      <Header tab={tab} due={due} onTab={setTab} onSignOut={signOut} />
      <main>
        {error && <p role="alert" className="error">{error}</p>}
        {tab === 'dashboard' ? (
          <Family
            today={today}
            name={familyName}
            rows={family}
            due={due}
            checkedIn={checkIns.some((c) => c.check_date === today)}
            onCheckIn={() => setTab('tracking')}
          />
        ) : (
          <Mine key={today} today={today} profile={profile} checkIns={checkIns} due={due} onSaved={() => load()} />
        )}
      </main>
    </>
  );
}

/** The open page lives in the address, so links, refresh and the back button work. */
function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const sync = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  return hash;
}

function useTab(): [Tab, (t: Tab) => void] {
  const tab = useHash() === '#tracking' ? 'tracking' : 'dashboard';
  const go = useCallback((t: Tab) => {
    window.location.hash = t;
  }, []);
  return [tab, go];
}
