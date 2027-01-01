import { expect, test } from 'vitest';
import { addDays, byMonth, byWeek, describePct, latestFriday, pctLost, weighInDue, weightRequired, weighed } from './progress';

const c = (check_date: string, weight_lb: number | null) => ({ check_date, weight_lb, note: null, weighed_at: null });

test('latestFriday', () => {
  expect(latestFriday('2027-01-01')).toBe('2027-01-01');
  expect(latestFriday('2027-01-07')).toBe('2027-01-01');
  expect(latestFriday('2027-01-08')).toBe('2027-01-08');
  expect(latestFriday('2027-03-15')).toBe('2027-03-12'); // across DST change
});

test('Friday needs a weight and a missed one carries over', () => {
  const log = [c('2026-12-30', 190)];
  expect(weightRequired('2026-12-31', '2026-12-30', log)).toBe(false);
  expect(weightRequired('2027-01-01', '2026-12-30', log)).toBe(true);
  expect(weightRequired('2027-01-04', '2026-12-30', log)).toBe(true);
  log.push(c('2027-01-04', 188));
  expect(weightRequired('2027-01-05', '2026-12-30', log)).toBe(false);
  expect(weightRequired('2027-01-08', '2026-12-30', log)).toBe(true);
});

test('weighInDue clears once today is logged', () => {
  expect(weighInDue('2027-01-08', '2027-01-01', [c('2027-01-01', 190)])).toBe(true);
  expect(weighInDue('2027-01-08', '2027-01-01', [c('2027-01-01', 190), c('2027-01-08', 189)])).toBe(false);
});

test('joining midweek is not overdue for the Friday before', () => {
  expect(weightRequired('2027-01-07', '2027-01-06', [c('2027-01-06', 190)])).toBe(false);
});

test('percentages', () => {
  expect(describePct(pctLost(190, 180))).toBe('5.3% lost');
  expect(describePct(-0.44)).toBe('0.4% gained');
  expect(describePct(-0.01)).toBe('No change');
});

test('months add up to the total', () => {
  const pts = weighed([c('2027-02-20', 180), c('2027-01-01', 200), c('2027-01-29', 194), c('2027-02-01', null)]);
  const months = byMonth(pts);
  expect(months.map((m) => m.lost)).toEqual([6, 14]);
  expect(months.reduce((s, m) => s + m.pct, 0)).toBeCloseTo(pctLost(200, 180));
});

test('weeks compare Friday weigh-ins, using the make-up when Friday was missed', () => {
  const pts = weighed([
    c('2027-01-01', 200), c('2027-01-05', 190), c('2027-01-08', 198), c('2027-01-18', 199),
  ]);
  expect(byWeek(pts)).toEqual([
    { friday: '2027-01-08', lost: 2 },
    { friday: '2027-01-15', lost: -1 },
  ]);
  expect(byWeek(pts.slice(0, 1))).toEqual([]);
});

test('addDays crosses months and years', () => {
  expect(addDays(latestFriday('2026-12-31'), 7)).toBe('2027-01-01');
  expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
});
