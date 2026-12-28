/* Wins waiting to reach the server.

   Every win is written here first and sent straight after, because a popup can
   be closed (and its requests cancelled) at any moment. The service worker sends
   whatever is left. Each win carries its own id, so sending one twice can't
   log it twice. */
import { categoryWriteFields } from '../../src/lib/categories';
import type { Win } from '../../src/lib/winsData';
import { refreshSession, storedUser, supabase } from './supabase';

export const QUEUE_KEY = 'dw_queue';
export const RETRY_ALARM = 'dw-send-queue';

export interface QueuedWin extends Win {
  userId: string;
}

export async function readQueue(): Promise<QueuedWin[]> {
  const value = (await chrome.storage.local.get(QUEUE_KEY))[QUEUE_KEY];
  return Array.isArray(value) ? (value as QueuedWin[]) : [];
}

/** Runs one at a time across the popup and the service worker, so neither the
    queue nor its alarm is changed from a stale reading. */
async function withQueueLock(run: () => Promise<void>): Promise<void> {
  await navigator.locks.request('dw-queue', run);
}

const setRetryAlarm = () => chrome.alarms.create(RETRY_ALARM, { periodInMinutes: 1 });

export async function enqueue(win: QueuedWin): Promise<void> {
  await withQueueLock(async () => {
    await chrome.storage.local.set({ [QUEUE_KEY]: [...(await readQueue()), win] });
    // Set before the first attempt, so a popup closed halfway is still covered.
    await setRetryAlarm();
  });
}

/** True when the server has the win. */
async function send(win: QueuedWin): Promise<boolean> {
  const insert = (category: ReturnType<typeof categoryWriteFields>) =>
    supabase.from('accomplishments').insert({
      id: win.id,
      user_id: win.userId,
      text: win.text,
      created_at: new Date(win.ts).toISOString(),
      ...category,
    });
  let { error } = await insert(categoryWriteFields(win.categoryId));
  // 23503: the category was deleted elsewhere. The database maps the old text
  // column to one that exists.
  if (error?.code === '23503') ({ error } = await insert({ category: 'work' }));
  // 23505: an earlier attempt arrived, only its answer was lost.
  if (error && error.code !== '23505') {
    console.warn('Could not send a win yet:', error.message);
    return false;
  }
  return true;
}

/** Sends the signed-in account's waiting wins. Wins of another account stay
    until that account signs in again. */
export async function sendQueue(): Promise<void> {
  await navigator.locks.request('dw-send', async () => {
    const user = await storedUser();
    const mine = user ? (await readQueue()).filter((w) => w.userId === user.id) : [];
    if (mine.length && navigator.onLine && (await refreshSession())) {
      for (const win of mine) {
        if (!(await send(win))) continue;
        await withQueueLock(async () => {
          await chrome.storage.local.set({ [QUEUE_KEY]: (await readQueue()).filter((w) => w.id !== win.id) });
        });
      }
    }
    await withQueueLock(async () => {
      const left = !!user && (await readQueue()).some((w) => w.userId === user.id);
      if (left) await setRetryAlarm();
      else await chrome.alarms.clear(RETRY_ALARM);
    });
  });
}
