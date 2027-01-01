import { useState, type FormEvent } from 'react';
import { Chart } from './Chart';
import { WeeklyChart } from './WeeklyChart';
import {
  addDays, byMonth, byWeek, describeLb, describePct, formatDay, formatTime, latestFriday, pctLost, START, tone, weighed, weightRequired, type CheckIn,
} from './progress';
import { messageOf, saveCheckIn, type Profile } from './supabase';

type Props = {
  today: string;
  profile: Profile;
  checkIns: CheckIn[];
  due: boolean;
  onSaved: () => Promise<void>;
};

const LONG = { weekday: 'long', month: 'long', day: 'numeric' } as const;
const SHORT = { weekday: 'short', month: 'short', day: 'numeric' } as const;

export function Mine({ today, profile, checkIns, due, onSaved }: Props) {
  const [view, setView] = useState<'daily' | 'monthly'>('daily');
  const [day, setDay] = useState(today);

  const points = weighed(checkIns);
  const months = byMonth(points);
  const start = points[0]?.weight ?? 0;
  const now = points.at(-1)?.weight ?? 0;

  const edit = (d: string) => {
    setDay(d);
    document.getElementById('check-in')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="tracking">
      <section id="check-in" className={due && day === today ? 'panel needs' : 'panel'}>
        {today < START ? (
          <>
            <h1>Starts {formatDay(START, { weekday: 'long' })}</h1>
            <p>Come back on {formatDay(START, { month: 'long', day: 'numeric' })} to weigh in. That will be your starting weight.</p>
          </>
        ) : (
          <CheckInForm
            key={day}
            day={day}
            today={today}
            profile={profile}
            checkIns={checkIns}
            onPickDay={setDay}
            onSaved={onSaved}
          />
        )}
      </section>

      <section>
        <h2>Your progress</h2>
        <p className="lede">Your family never sees this page.</p>
        {points.length === 0 ? (
          <p>Your numbers and charts start with your first weigh-in.</p>
        ) : (
          <dl className="stats">
            <div><dt>Since {formatDay(profile.start_date, { month: 'short', day: 'numeric' })}</dt><dd className={tone(pctLost(start, now))}>{describePct(pctLost(start, now))}</dd></div>
            <div><dt>Pounds</dt><dd className={tone(start - now)}>{describeLb(start - now)}</dd></div>
            <div><dt>Latest weight</dt><dd>{now.toFixed(1)} lb</dd></div>
          </dl>
        )}

        <h3>Weight (lb)</h3>
        <div className="toggle" role="group" aria-label="Show progress by">
          <button aria-pressed={view === 'daily'} onClick={() => setView('daily')}>Daily</button>
          <button aria-pressed={view === 'monthly'} onClick={() => setView('monthly')}>Monthly</button>
        </div>

        {view === 'daily' ? (
          <Chart points={points} label={(d) => formatDay(d, { month: 'short', day: 'numeric' })} />
        ) : (
          <Chart
            points={months.map((m) => ({ date: `${m.month}-01`, weight: m.weight }))}
            label={(d) => formatDay(d, { month: 'short', year: 'numeric' })}
          />
        )}

        <h3>Change each week (lb)</h3>
        <p className="lede">From one Friday weigh-in to the next.</p>
        <WeeklyChart weeks={byWeek(points)} />

        <h3>{view === 'daily' ? 'Every check-in' : 'Month by month'}</h3>
        {view === 'daily' ? (
            <div className="scroll">
              <table>
                <thead><tr><th>Day</th><th className="num">Weight</th><th>Note</th><th /></tr></thead>
                <tbody>
                  {checkIns.map((c) => (
                    <tr key={c.check_date}>
                      <td>{formatDay(c.check_date, SHORT)}</td>
                      <td className="num">{c.weight_lb === null ? '–' : `${Number(c.weight_lb).toFixed(1)} lb`}
                        {c.weighed_at && <small>{formatTime(c.weighed_at)}</small>}
                      </td>
                      <td className="note">{c.note}</td>
                      <td>
                        <button className="quiet" aria-label={`Edit ${formatDay(c.check_date, LONG)}`} onClick={() => edit(c.check_date)}>
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
        ) : (
            <div className="scroll">
              <table>
                <thead><tr><th>Month</th><th className="num">Weight</th><th>Pounds</th><th>Percent</th></tr></thead>
                <tbody>
                  {months.toReversed().map((m) => (
                    <tr key={m.month}>
                      <td>{formatDay(`${m.month}-01`, { month: 'short', year: 'numeric' })}</td>
                      <td className="num">{m.weight.toFixed(1)} lb</td>
                      <td className={tone(m.lost)}>{describeLb(m.lost)}</td>
                      <td className={tone(m.pct)}>{describePct(m.pct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
        )}
      </section>
    </div>
  );
}

type FormProps = Omit<Props, 'due'> & { day: string; onPickDay: (d: string) => void };

function CheckInForm({ day, today, profile, checkIns, onPickDay, onSaved }: FormProps) {
  const existing = checkIns.find((c) => c.check_date === day);
  const [weight, setWeight] = useState(existing?.weight_lb?.toString() ?? '');
  const [time, setTime] = useState(existing?.weighed_at?.slice(0, 5) ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  const required = weightRequired(day, profile.start_date, checkIns);
  const isFriday = latestFriday(day) === day;
  const why =
    day === profile.start_date
      ? 'This is your starting weight.'
      : isFriday
        ? 'It’s Friday, so a weight is required.'
        : 'You haven’t weighed in since Friday, so a weight is required.';

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSaved(false);
    try {
      await saveCheckIn(profile.id, {
        check_date: day,
        weight_lb: weight === '' ? null : Number(weight),
        weighed_at: weight === '' ? null : time || null,
        note: note.trim() || null,
      });
      await onSaved();
      setSaved(true);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} onChange={() => setSaved(false)}>
      <h1>{day === today ? 'Today’s check-in' : 'Edit a check-in'}</h1>
      <Week day={day} today={today} startDate={profile.start_date} checkIns={checkIns} onPick={onPickDay} />
      <label>
        Or pick a date
        <input
          type="date"
          required
          min={profile.start_date}
          max={today}
          value={day}
          onChange={(e) => {
            const d = e.target.value;
            if (d >= profile.start_date && d <= today) onPickDay(d);
          }}
        />
      </label>
      <label>
        Weight (lb){!required && ', optional'}
        <input
          className="weight"
          type="number"
          inputMode="decimal"
          min={50}
          max={999}
          step={0.1}
          required={required}
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
        />
        {required && <small>{why}</small>}
      </label>
      <label>
        Time of weigh-in, optional
        <span className="row">
          <input
            className="time"
            type="time"
            disabled={weight === ''}
            value={weight === '' ? '' : time}
            onChange={(e) => setTime(e.target.value)}
          />
          {day === today && weight !== '' && (
            <button type="button" onClick={() => setTime(new Date().toTimeString().slice(0, 5))}>Now</button>
          )}
        </span>
      </label>
      <label>
        Note, optional
        <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="row">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save check-in'}</button>
        {day !== today && <button type="button" className="quiet" onClick={() => onPickDay(today)}>Back to today</button>}
        {saved && <span role="status">✓ Saved</span>}
      </div>
    </form>
  );
}

type WeekProps = { day: string; today: string; startDate: string; checkIns: CheckIn[]; onPick: (d: string) => void };

/** The last seven days at a glance; tap one to fill it in or fix it. */
function Week({ day, today, startDate, checkIns, onPick }: WeekProps) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <div className="week" role="group" aria-label="Last seven days">
      {days.map((d) => {
        const c = checkIns.find((x) => x.check_date === d);
        const [mark, state] = !c ? ['', 'no check-in'] : c.weight_lb === null ? ['•', 'checked in, no weight'] : ['✓', 'weighed in'];
        return (
          <button
            key={d}
            type="button"
            disabled={d < startDate}
            aria-pressed={d === day}
            aria-label={`${formatDay(d, LONG)}, ${state}`}
            onClick={() => onPick(d)}
          >
            <span>{formatDay(d, { weekday: 'short' })}</span>
            <strong>{formatDay(d, { day: 'numeric' })}</strong>
            <span>{mark || '\u00a0'}</span>
          </button>
        );
      })}
    </div>
  );
}
