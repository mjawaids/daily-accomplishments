/* What the popup shows besides the composer: streak, this week and today's wins.
   The last answer is kept, so the popup has something to show at once and while
   offline. */
import { computeStreak, entriesThisWeek, startOfDay, toWin } from '../../src/lib/winsData';
import type { Win } from '../../src/lib/winsData';
import type { Database } from '../../src/lib/supabase';
import { supabase } from './supabase';

type Row = Database['public']['Tables']['accomplishments']['Row'];

export interface Summary {
  /** When each win was logged; the streak and week count need nothing else. */
  times: number[];
  today: Win[];
}

const cacheKey = (userId: string) => 'dw_summary_' + userId;

export function readCachedSummary(userId: string): Summary | null {
  try {
    const summary = JSON.parse(localStorage.getItem(cacheKey(userId)) || 'null') as Summary | null;
    if (!summary) return null;
    const midnight = startOfDay(Date.now());
    return { times: summary.times, today: summary.today.filter((w) => w.ts >= midnight) };
  } catch {
    return null;
  }
}

/** Throws when the server can't be reached. */
export async function fetchSummary(userId: string): Promise<Summary> {
  const wins = supabase.from('accomplishments');
  const [all, today] = await Promise.all([
    wins.select('created_at').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase
      .from('accomplishments')
      .select('*')
      .eq('user_id', userId)
      .gte('created_at', new Date(startOfDay(Date.now())).toISOString())
      .order('created_at', { ascending: false }),
  ]);
  if (all.error) throw all.error;
  if (today.error) throw today.error;
  const summary: Summary = {
    times: (all.data as Pick<Row, 'created_at'>[]).map((r) => new Date(r.created_at).getTime()),
    today: (today.data as Row[]).map(toWin),
  };
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(summary));
  } catch {
    /* storage full: the popup only loses its instant first paint */
  }
  return summary;
}

/** The numbers and today's list, with wins that are still waiting to be sent. */
export function withQueued(summary: Summary, queued: Win[]) {
  const known = new Set(summary.today.map((w) => w.id));
  const waiting = queued.filter((w) => !known.has(w.id));
  const entries: Win[] = [
    ...summary.times.map((ts) => ({ id: '', text: '', categoryId: '', ts })),
    ...waiting,
  ];
  const midnight = startOfDay(Date.now());
  return {
    streak: computeStreak(entries),
    week: entriesThisWeek(entries),
    today: [...waiting.filter((w) => w.ts >= midnight), ...summary.today].sort((a, b) => b.ts - a.ts),
  };
}
