import { useEffect, useState } from 'react';
import { addDays, describePct, formatDay, latestFriday, tone } from './progress';
import { supabase, type FamilyRow } from './supabase';

type Props = {
  today: string;
  rows: FamilyRow[] | null;
  due: boolean;
  checkedIn: boolean;
  onCheckIn: () => void;
};

export function Family({ today, rows, due, checkedIn, onCheckIn }: Props) {
  const [period, setPeriod] = useState<'all' | 'month'>('all');
  if (!rows) return <p>Loading…</p>;

  const month = formatDay(today, { month: 'long' });
  const me = rows.find((r) => r.is_me);
  const value = (r: FamilyRow) => (period === 'all' ? r.pct_lost : r.pct_lost_month);
  const sorted = rows.toSorted((a, b) => value(b) - value(a));
  const weighedIn = rows.filter((r) => r.weighed_in_this_week).length;

  // One shared ruler, so bars compare fairly. At least 5% so early days don't look finished.
  const values = rows.map(value);
  const step = Math.max(...values.map(Math.abs)) > 10 ? 5 : Math.max(...values.map(Math.abs)) > 5 ? 2.5 : 1;
  const high = Math.max(5, Math.ceil(Math.max(...values) / step) * step);
  const low = Math.min(0, Math.floor(Math.min(...values) / step) * step);
  const at = (v: number) => ((v - low) / (high - low)) * 100;

  return (
    <>
      {me && (
        <section className="hero">
          <div>
            <h1>{describePct(me.pct_lost)}</h1>
            <p>Your progress since you started</p>
            <p>{month}: {describePct(me.pct_lost_month).toLowerCase()}</p>
          </div>
          <div className="next">
            <p>
              {due
                ? 'Your Friday weigh-in is due'
                : `Next weigh-in: ${formatDay(addDays(latestFriday(today), 7), { weekday: 'long', month: 'short', day: 'numeric' })}`}
            </p>
            {due || !checkedIn ? (
              <button onClick={onCheckIn}>{due ? 'Weigh in' : 'Check in for today'}</button>
            ) : (
              <p><strong>✓ Checked in today</strong></p>
            )}
          </div>
        </section>
      )}

      <section>
        <div className="heading">
          <h2>Family progress</h2>
          <div className="toggle" role="group" aria-label="Show progress for">
            <button aria-pressed={period === 'all'} onClick={() => setPeriod('all')}>Overall</button>
            <button aria-pressed={period === 'month'} onClick={() => setPeriod('month')}>{month}</button>
          </div>
        </div>
        <p className="lede">
          {weighedIn} of {rows.length} weighed in this week. Percent of starting weight; actual weights are never shown.
        </p>

        <ol className="board">
          {sorted.map((r) => {
            const v = value(r);
            return (
              <li key={`${r.first_name} ${r.last_name} ${r.is_me}`} className={r.is_me ? 'me' : undefined}>
                <div className="who">
                  <h3>{`${r.first_name} ${r.last_name}`.trim()}{r.is_me && <span> (you)</span>}</h3>
                  <p className={`big ${tone(v) ?? ''}`}>{describePct(v)}</p>
                </div>
                <div className="ruler" aria-hidden="true">
                  <div
                    className={v < 0 ? 'gain' : undefined}
                    style={{ left: `${at(Math.min(v, 0))}%`, width: `${at(Math.abs(v)) - at(0)}%` }}
                  />
                  {low < 0 && <i style={{ left: `${at(0)}%` }} />}
                </div>
                <p className="meta">
                  {r.weighed_in_this_week ? '✓ Weighed in this week' : 'Hasn’t weighed in this week'}
                </p>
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
    const text = `Join our family weigh-in: ${window.location.origin}\nFamily code: ${code}`;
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
