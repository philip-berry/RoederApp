import { useEffect, useState } from 'react';
import { addDays, describePct, formatDay, latestFriday, START, tone } from './progress';
import { supabase, type FamilyRow } from './supabase';

type Props = {
  today: string;
  name: string;
  rows: FamilyRow[] | null;
  due: boolean;
  checkedIn: boolean;
  onCheckIn: () => void;
};

const PERIODS = [
  { key: 'pct_lost', name: 'Overall', none: 'Not started', month: '-' },
  { key: 'pct_lost_january', name: 'January', none: 'No weigh-in yet', month: '2027-01' },
  { key: 'pct_lost_february', name: 'February', none: 'No weigh-in yet', month: '2027-02' },
] as const;

export function Family({ today, name, rows, due, checkedIn, onCheckIn }: Props) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(PERIODS[0]);
  if (!rows) return <p>Loading…</p>;

  const begun = today >= START;
  const startDay = formatDay(START, { weekday: 'long', month: 'long', day: 'numeric' });
  const me = rows.find((r) => r.is_me);
  const thisMonth = PERIODS.find((p) => today.startsWith(p.month));
  const mine = me && thisMonth ? me[thisMonth.key] : null;
  const value = (r: FamilyRow) => r[period.key];
  const sorted = rows.toSorted((a, b) => (value(b) ?? -Infinity) - (value(a) ?? -Infinity));
  const weighedIn = rows.filter((r) => r.weighed_in_this_week).length;

  // One shared ruler, so bars compare fairly. At least 5% so early days don't look finished.
  const values = rows.map((r) => value(r) ?? 0);
  const step = Math.max(...values.map(Math.abs)) > 10 ? 5 : Math.max(...values.map(Math.abs)) > 5 ? 2.5 : 1;
  const high = Math.max(5, Math.ceil(Math.max(...values) / step) * step);
  const low = Math.min(0, Math.floor(Math.min(...values) / step) * step);
  const at = (v: number) => ((v - low) / (high - low)) * 100;

  return (
    <>
      {me && (
        <section className="hero">
          <div>
            {me.pct_lost === null ? (
              <>
                <h1>{begun ? 'Time to start' : `Starts ${formatDay(START, { weekday: 'long' })}`}</h1>
                <p>{begun ? 'Your first weigh-in' : `Your ${formatDay(START, { month: 'long', day: 'numeric' })} weigh-in`} sets your starting weight</p>
              </>
            ) : (
              <>
                <h1>{describePct(me.pct_lost)}</h1>
                <p>Your progress since you started</p>
                {thisMonth && mine !== null && <p>{thisMonth.name}: {describePct(mine).toLowerCase()}</p>}
              </>
            )}
          </div>
          <div className="next">
            <p>
              {due
                ? 'Your Friday weigh-in is due'
                : `Next weigh-in: ${formatDay(addDays(latestFriday(today), 7), { weekday: 'long', month: 'short', day: 'numeric' })}`}
            </p>
            {begun && (due || !checkedIn ? (
              <button onClick={onCheckIn}>{due ? 'Weigh in' : 'Check in for today'}</button>
            ) : (
              <p><strong>✓ Checked in today</strong></p>
            ))}
          </div>
        </section>
      )}

      <section>
        <div className="heading">
          <h2>{name}</h2>
          <div className="toggle" role="group" aria-label="Show progress for">
            {PERIODS.map((p) => (
              <button key={p.key} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p.name}</button>
            ))}
          </div>
        </div>
        <p className="lede">
          {begun ? `${weighedIn} of ${rows.length} weighed in this week.` : `Starts ${startDay}.`} Percent of starting weight; actual weights are never shown.
        </p>

        <ol className="board">
          {sorted.map((r) => {
            const pct = value(r);
            const v = pct ?? 0;
            return (
              <li key={`${r.first_name} ${r.last_name} ${r.is_me}`} className={r.is_me ? 'me' : undefined}>
                <div className="who">
                  <h3>{`${r.first_name} ${r.last_name}`.trim()}{r.is_me && <span> (you)</span>}</h3>
                  <p className={`big ${tone(v) ?? ''}`}>{pct === null ? period.none : describePct(pct)}</p>
                </div>
                <div className="ruler" aria-hidden="true">
                  <div
                    className={v < 0 ? 'gain' : undefined}
                    style={{ left: `${at(Math.min(v, 0))}%`, width: `${at(Math.abs(v)) - at(0)}%` }}
                  />
                  {low < 0 && <i style={{ left: `${at(0)}%` }} />}
                </div>
                {begun && (
                  <p className="meta">
                    {r.weighed_in_this_week ? '✓ Weighed in this week' : 'Hasn’t weighed in this week'}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        <div className="scale" aria-hidden="true">
          <span style={{ left: `${at(0)}%` }}>0%</span>
          <span className="end">{high}% lost</span>
        </div>
      </section>

      <Invite alone={rows.length === 1} />
    </>
  );
}

function Invite({ alone }: { alone: boolean }) {
  const [code, setCode] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    let stale = false;
    void supabase.rpc('family_code').then(({ data }) => !stale && setCode(data ?? ''));
    return () => {
      stale = true;
    };
  }, []);

  if (!code) return null;

  async function copy() {
    const text = `Join ${name} on Family Weigh-In: ${window.location.origin}\nFamily code: ${code}`;
    try {
      await navigator.clipboard.writeText(text);
      setStatus('✓ Copied. Paste it into a text or email.');
    } catch {
      setStatus('Couldn’t copy. Share the code shown here instead.');
    }
  }

  return (
    <section className="invite">
      <h2>{alone ? 'It’s just you so far' : 'Invite someone'}</h2>
      <p className="lede">They’ll need this site’s address and the family code <strong>{code}</strong></p>
      <div className="row">
        <button onClick={() => void copy()}>Copy invite</button>
        {status && <span role="status">{status}</span>}
      </div>
    </section>
  );
}
