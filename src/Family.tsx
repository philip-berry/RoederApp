import { useEffect, useState } from 'react';
import { describePct, formatDay } from './progress';
import { loadFamily, messageOf, supabase, type FamilyRow } from './supabase';

type Props = { today: string; due: boolean; onWeighIn: () => void };

export function Family({ today, due, onWeighIn }: Props) {
  const [rows, setRows] = useState<FamilyRow[] | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let stale = false;
    loadFamily(today).then(
      (r) => !stale && setRows(r),
      (e) => !stale && setError(messageOf(e)),
    );
    void supabase.rpc('family_code').then(({ data }) => !stale && setCode(data ?? ''));
    return () => {
      stale = true;
    };
  }, [today]);

  // One shared ruler, so bars compare fairly. At least 5% so early days don't look finished.
  const max = Math.max(5, Math.ceil(Math.max(0, ...(rows ?? []).map((r) => r.pct_lost)) / 5) * 5);

  return (
    <>
      {due && (
        <div className="due">
          <p><strong>Your Friday weigh-in is due.</strong></p>
          <button className="primary" onClick={onWeighIn}>Weigh in</button>
        </div>
      )}
      <h1>Family progress</h1>
      <p className="lede">Percent of starting weight lost or gained. Nobody’s actual weight appears here.</p>
      {error && <p role="alert" className="error">{error}</p>}
      {!rows && !error && <p>Loading…</p>}
      {rows && (
        <ol className="board">
          {rows.map((r, i) => (
            <li key={i} className={r.is_me ? 'me' : undefined}>
              <div className="who">
                <h2>{`${r.first_name} ${r.last_name}`.trim()}{r.is_me && <span> (you)</span>}</h2>
                <p className="big">{describePct(r.pct_lost)}</p>
              </div>
              <div className="ruler" aria-hidden="true">
                <div style={{ width: `${(Math.max(0, r.pct_lost) / max) * 100}%` }} />
              </div>
              <div className="meta">
                <span>{formatDay(today, { month: 'long' })}: {describePct(r.pct_lost_month).toLowerCase()}</span>
                <span>{r.weighed_in_this_week ? '✓ Weighed in this week' : 'Weigh-in due'}</span>
              </div>
            </li>
          ))}
          <li className="scale" aria-hidden="true">
            <span>0%</span><span>{max / 2}%</span><span>{max}%</span>
          </li>
        </ol>
      )}
      {code && (
        <p className="invite">
          To invite someone, send them this site’s address and the family code <strong>{code}</strong>
        </p>
      )}
    </>
  );
}
