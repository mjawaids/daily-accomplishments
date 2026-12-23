/* DailyWins — Free and Pro: what each plan includes, prices, and the account's
   current plan.

   The plan lives on the account (`profiles`, written only by the Paddle
   webhook), so a subscription bought on the website also works in the Google
   Play app.

   Free limits apply only once Pro can actually be bought (`proOnSale`): a build
   without the Paddle prices behaves as if every feature were free, so a missing
   variable can never lock people out of something they have no way to buy. */

import { supabase } from './supabase';
import type { Database } from './supabase';
import { dayKeyTs, isoLocal, shiftDayKey } from './winsData';
import type { Win } from './winsData';

export type Plan = 'free' | 'pro';
export type BillingInterval = 'monthly' | 'yearly';
/** The Pro features a Free account can run into. */
export type ProFeature = 'history' | 'search' | 'insights' | 'categories';

type Profile = Database['public']['Tables']['profiles']['Row'];

/** Shown prices, in US dollars. Paddle charges what the price IDs say, so keep
    the two in step. */
export const PRO_PRICES: Record<BillingInterval, { amount: number; label: string }> = {
  monthly: { amount: 7.99, label: '$7.99' },
  yearly: { amount: 59.99, label: '$59.99' },
};
export const YEARLY_PER_MONTH = `$${(PRO_PRICES.yearly.amount / 12).toFixed(2)}`;
export const YEARLY_SAVING = `${Math.round((1 - PRO_PRICES.yearly.amount / (PRO_PRICES.monthly.amount * 12)) * 100)}%`;

/** Days of history a Free account sees, today included. */
export const FREE_HISTORY_DAYS = 30;

export const PRO_PRICE_IDS: Record<BillingInterval, string | undefined> = {
  monthly: import.meta.env.VITE_PADDLE_PRICE_PRO_MONTHLY,
  yearly: import.meta.env.VITE_PADDLE_PRICE_PRO_YEARLY,
};

/** Whether this build can sell Pro, and so whether Free limits apply. */
export const proOnSale = !!(
  import.meta.env.VITE_PADDLE_CLIENT_TOKEN &&
  PRO_PRICE_IDS.monthly &&
  PRO_PRICE_IDS.yearly
);

export interface PlanInfo {
  plan: Plan;
  /** Paddle is retrying a failed renewal; Pro stays on meanwhile. */
  pastDue: boolean;
  renewsAt: string | null;
  /** Set when the subscription is cancelled but still runs until this date. */
  endsAt: string | null;
  /** Pro given for free, with no subscription behind it: nothing renews and
      there is nothing to manage. `endsAt` is its last day, if it has one. */
  free: boolean;
}

const FREE: PlanInfo = { plan: 'free', pastDue: false, renewsAt: null, endsAt: null, free: false };

type PlanRow = Pick<
  Profile,
  'subscription_plan' | 'subscription_status' | 'paddle_subscription_id' | 'current_period_ends_at' | 'cancel_at'
>;

/** A missing row is a Free account: `profiles` rows are only created at sign-up
    since September 2026, or by the first purchase. */
export function planFromProfile(row: PlanRow | null, now: number = Date.now()): PlanInfo {
  if (!row || row.subscription_plan !== 'pro') return FREE;
  const status = row.subscription_status;
  if (status !== 'active' && status !== 'past_due') return FREE;
  if (!row.paddle_subscription_id) {
    // Free Pro. No Paddle event will ever end it, so its own date has to.
    const endsAt = row.current_period_ends_at;
    if (endsAt && Date.parse(endsAt) <= now) return FREE;
    return { plan: 'pro', pastDue: false, renewsAt: null, endsAt, free: true };
  }
  return {
    plan: 'pro',
    pastDue: status === 'past_due',
    renewsAt: row.cancel_at ? null : row.current_period_ends_at,
    endsAt: row.cancel_at,
    free: false,
  };
}

const cacheKey = (userId: string) => 'dw_plan_' + userId;

function readCachedPlan(userId: string): PlanInfo | null {
  try {
    const raw = localStorage.getItem(cacheKey(userId));
    return raw ? (JSON.parse(raw) as PlanInfo) : null;
  } catch {
    return null;
  }
}

/** Reads the plan from the server; throws when it can't be reached. */
export async function fetchPlan(userId: string): Promise<PlanInfo> {
  const { data, error } = await supabase
    .from('profiles')
    .select('subscription_plan, subscription_status, paddle_subscription_id, current_period_ends_at, cancel_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  const info = planFromProfile(data as PlanRow | null);
  try {
    localStorage.setItem(cacheKey(userId), JSON.stringify(info));
  } catch {
    /* ignore quota errors */
  }
  return info;
}

/** The plan, falling back to the last one seen on this device. Null when it has
    never been seen; the app then leaves everything open rather than hide a
    paying customer's wins. */
export async function loadPlan(userId: string): Promise<PlanInfo | null> {
  if (!navigator.onLine) return readCachedPlan(userId);
  try {
    return await fetchPlan(userId);
  } catch (err) {
    console.error('Error loading plan:', err);
    return readCachedPlan(userId);
  }
}

/** Local midnight at the start of the first day a Free account can see. */
export function freeHistoryStart(now: number = Date.now()): number {
  return dayKeyTs(shiftDayKey(isoLocal(new Date(now)), -(FREE_HISTORY_DAYS - 1)));
}

/** The wins a Free account sees. Older ones are kept, only not shown. */
export function withinFreeHistory(entries: Win[], now: number = Date.now()): Win[] {
  const start = freeHistoryStart(now);
  return entries.filter((e) => e.ts >= start);
}

/** "Jan 5, 2027" */
export function planDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}
