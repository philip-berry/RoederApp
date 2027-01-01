import { createClient } from '@supabase/supabase-js';
import { START, type CheckIn } from './progress';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Read before the client strips it: a used or expired email link lands here with an error.
export const linkError =
  new URLSearchParams(window.location.hash.slice(1)).get('error_description') ?? '';

export const configured = Boolean(url && key);
export const supabase = createClient(url || 'http://localhost', key || 'missing');

export type Profile = { id: string; start_date: string };
export type FamilyRow = {
  first_name: string;
  last_name: string;
  is_me: boolean;
  pct_lost: number | null; // null until the first weigh-in that counts
  pct_lost_january: number | null; // null until weighed in that month
  pct_lost_february: number | null;
  weighed_in_this_week: boolean;
};

export async function loadProfile(): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, start_date')
    .maybeSingle();
  if (error) throw error;
  // Joining early doesn't start the clock early.
  return data && { ...data, start_date: data.start_date < START ? START : data.start_date };
}

/** Only days that count: anything before the start stays saved but unused. */
export async function loadCheckIns(): Promise<CheckIn[]> {
  const size = 1000; // Supabase caps a response at 1000 rows
  const all: CheckIn[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await supabase
      .from('check_ins')
      .select('check_date, weight_lb, note, weighed_at')
      .gte('check_date', START)
      .order('check_date', { ascending: false })
      .range(from, from + size - 1);
    if (error) throw error;
    all.push(...data);
    if (data.length < size) return all;
  }
}

export async function loadFamilyName(): Promise<string> {
  const { data, error } = await supabase.rpc('family_name');
  if (error) throw error;
  return data;
}

export async function loadFamily(today: string): Promise<FamilyRow[]> {
  const { data, error } = await supabase.rpc('family_progress', { p_today: today });
  if (error) throw error;
  return data;
}

/** Update first, insert if the day is new: users may not change a row's date or owner. */
export async function saveCheckIn(userId: string, c: CheckIn): Promise<void> {
  const values = { weight_lb: c.weight_lb, note: c.note, weighed_at: c.weighed_at };
  const updated = await supabase
    .from('check_ins')
    .update(values)
    .eq('user_id', userId)
    .eq('check_date', c.check_date)
    .select('check_date');
  if (updated.error) throw updated.error;
  if (updated.data.length > 0) return;
  const { error } = await supabase
    .from('check_ins')
    .insert({ user_id: userId, check_date: c.check_date, ...values });
  if (error) throw error;
}

export function messageOf(e: unknown): string {
  const m = (e as { message?: string } | null)?.message ?? '';
  if (/fetch|network/i.test(m)) return 'Can’t reach the server. Check your connection and try again.';
  switch ((e as { code?: string } | null)?.code) {
    case 'invalid_credentials':
      return 'That email and password don’t match.';
    case 'over_email_send_rate_limit':
      return 'Too many emails sent just now. Wait a few minutes, then try again.';
    case 'email_address_not_authorized':
      return 'We can’t send email to that address yet. Ask whoever runs this site to finish the email setup.';
  }
  return m || 'Something went wrong. Try again.';
}
