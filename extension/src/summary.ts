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

export function cacheSummary(userId: string, summary: Summary): Summary {
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(summary));
  } catch {
    /* storage full: the popup only loses its instant first paint */
  }
  return summary;
}

/** The summary with wins that have just been sent, so they don't vanish between
    leaving the queue and the next answer from the server. */
export function addSent(userId: string, summary: Summary, sent: Win[]): Summary {
  const fresh = sent.filter((w) => !summary.times.includes(w.ts));
  if (!fresh.length) return summary;
  const midnight = startOfDay(Date.now());
  return cacheSummary(userId, {
    times: [...fresh.map((w) => w.ts), ...summary.times],
    today: [...fresh.filter((w) => w.ts >= midnight), ...summary.today],
  });
}

const PAGE = 1000; // the most rows Supabase returns at once by default

async function fetchTimes(userId: string): Promise<number[]> {
  const times: number[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from('accomplishments')
      .select('created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('id')
      .range(times.length, times.length + PAGE - 1);
    if (error) throw error;
    const rows = data as Pick<Row, 'created_at'>[];
    times.push(...rows.map((r) => new Date(r.created_at).getTime()));
    if (rows.length < PAGE) return times;
  }
}

/** Throws when the server can't be reached. The caller stores the answer. */
export async function fetchSummary(userId: string): Promise<Summary> {
  const [times, today] = await Promise.all([
    fetchTimes(userId),
    supabase
      .from('accomplishments')
      .select('*')
      .eq('user_id', userId)
      .gte('created_at', new Date(startOfDay(Date.now())).toISOString())
      .order('created_at', { ascending: false }),
  ]);
  if (today.error) throw today.error;
  return { times, today: (today.data as Row[]).map(toWin) };
}

/** The numbers and today's list, with wins that are still waiting to be sent.
    The numbers are null while the history is unknown: counting only the waiting
    wins would show a long streak as one day. */
export function withQueued(summary: Summary | null, queued: Win[]) {
  const midnight = startOfDay(Date.now());
  const isToday = (w: Win) => w.ts >= midnight;
  if (!summary) return { numbers: null, today: queued.filter(isToday).sort((a, b) => b.ts - a.ts) };
  const known = new Set(summary.today.map((w) => w.id));
  const waiting = queued.filter((w) => !known.has(w.id));
  // A waiting win whose answer got lost can already be in the history.
  const times = new Set([...summary.times, ...waiting.map((w) => w.ts)]);
  const entries: Win[] = [...times].map((ts) => ({ id: '', text: '', categoryId: '', ts }));
  return {
    numbers: { streak: computeStreak(entries), week: entriesThisWeek(entries) },
    today: [...waiting.filter(isToday), ...summary.today].sort((a, b) => b.ts - a.ts),
  };
}
