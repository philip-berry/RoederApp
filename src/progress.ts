// Dates are local calendar days as 'YYYY-MM-DD', which also sort correctly as strings.
export type CheckIn = { check_date: string; weight_lb: number | null; note: string | null; weighed_at: string | null };
export type Weighed = { date: string; weight: number };

/** First day that counts. Also fixed in the database: enforce_check_in(), family_progress(). */
export const START = '2027-01-01';

export function toDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const parse = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids DST edges
};

export function latestFriday(day: string): string {
  const d = parse(day);
  d.setDate(d.getDate() - ((d.getDay() + 2) % 7));
  return toDay(d);
}

export function addDays(day: string, n: number): string {
  const d = parse(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

export function formatDay(day: string, opts: Intl.DateTimeFormatOptions): string {
  return parse(day).toLocaleDateString(undefined, opts);
}

/** Mirrors enforce_check_in() in the migration, which has the final say. */
export function weightRequired(day: string, startDate: string, checkIns: CheckIn[]): boolean {
  if (day === startDate) return true;
  const friday = latestFriday(day);
  if (friday < START || friday < startDate) return false;
  return !checkIns.some(
    (c) => c.weight_lb !== null && c.check_date >= friday && c.check_date < day,
  );
}

/** True when today's Friday (or a missed one) still has no weight against it. */
export function weighInDue(today: string, startDate: string, checkIns: CheckIn[]): boolean {
  const loggedToday = checkIns.some((c) => c.check_date === today && c.weight_lb !== null);
  return !loggedToday && weightRequired(today, startDate, checkIns);
}

/** Oldest first, days without a weight dropped. */
export function weighed(checkIns: CheckIn[]): Weighed[] {
  return checkIns
    .filter((c) => c.weight_lb !== null)
    .map((c) => ({ date: c.check_date, weight: Number(c.weight_lb) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const pctLost = (start: number, now: number) => ((start - now) / start) * 100;

export type Month = { month: string; weight: number; lost: number; pct: number };

/** Month-end weights, each compared with the previous month's (or the start). */
export function byMonth(points: Weighed[]): Month[] {
  if (points.length === 0) return [];
  const start = points[0].weight;
  const ends = new Map<string, number>();
  for (const p of points) ends.set(p.date.slice(0, 7), p.weight);
  let previous = start;
  return [...ends].map(([month, weight]) => {
    const row = { month, weight, lost: previous - weight, pct: ((previous - weight) / start) * 100 };
    previous = weight;
    return row;
  });
}

export type Week = { friday: string; lost: number };

/**
 * Change between weekly weigh-ins. Each Friday-to-Thursday week is represented by
 * its first weight: the Friday one, or the make-up if Friday was missed.
 */
export function byWeek(points: Weighed[]): Week[] {
  const firsts = new Map<string, number>();
  for (const p of points) {
    const friday = latestFriday(p.date);
    if (!firsts.has(friday)) firsts.set(friday, p.weight);
  }
  const list = [...firsts];
  return list.slice(1).map(([friday, weight], i) => ({ friday, lost: list[i][1] - weight }));
}

/** '07:30:00' as the reader's locale writes it. */
export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Green for lost, red for gained, plain when it rounds to no change. */
export function tone(lost: number): string | undefined {
  if (Math.abs(lost).toFixed(1) === '0.0') return undefined;
  return lost > 0 ? 'lost-text' : 'gained-text';
}

/** "5.3% lost", "0.4% gained", "No change". */
export function describePct(pct: number): string {
  const r = Math.abs(pct).toFixed(1);
  if (r === '0.0') return 'No change';
  return `${r}% ${pct > 0 ? 'lost' : 'gained'}`;
}

export function describeLb(lost: number): string {
  const r = Math.abs(lost).toFixed(1);
  if (r === '0.0') return 'No change';
  return `${r} lb ${lost > 0 ? 'lost' : 'gained'}`;
}
