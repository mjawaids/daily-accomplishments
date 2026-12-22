/* Remembers that someone pressed "Get Pro" before they were signed in.

   Get Pro links (ibexoft.com, the pricing page, emails) look like
     https://dailywins.ibexoft.com/?auth=signup&checkout=pro&plan=yearly
   with plan=monthly or plan=yearly. The query string doesn't survive the Google
   redirect or an email confirmation link, so the choice is kept in localStorage
   for an hour, then picked up once the person is signed in (App.tsx). */

import type { BillingInterval } from './plan';

const KEY = 'dw_checkout_intent';
const MAX_AGE_MS = 60 * 60 * 1000;

/** The plan a Get Pro link asks for, or null when it isn't one. A link without
    a valid plan= gets yearly. */
export function intentFromSearch(search: string): BillingInterval | null {
  const params = new URLSearchParams(search);
  if (params.get('checkout') !== 'pro') return null;
  return params.get('plan') === 'monthly' ? 'monthly' : 'yearly';
}

/** The query string without the checkout parameters (with its leading `?`, or
    '' when empty), so a reload doesn't open the checkout again. */
export function stripCheckoutParams(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of ['checkout', 'plan', 'auth']) params.delete(key);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

export function saveIntent(interval: BillingInterval, now: number = Date.now()): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ interval, at: now }));
  } catch {
    /* storage blocked: the intent still works without a redirect in between */
  }
}

export function readIntent(now: number = Date.now()): BillingInterval | null {
  try {
    const { interval, at } = JSON.parse(localStorage.getItem(KEY) || 'null') ?? {};
    if (typeof at !== 'number' || now - at > MAX_AGE_MS) return null;
    return interval === 'monthly' || interval === 'yearly' ? interval : null;
  } catch {
    return null;
  }
}

export function clearIntent(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing stored */
  }
}
