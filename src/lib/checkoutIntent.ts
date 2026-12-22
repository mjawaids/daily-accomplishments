/* Remembers that someone pressed "Get Pro" before they were signed in.

   Get Pro links (ibexoft.com, the pricing page, emails) look like
     https://dailywins.ibexoft.com/get-pro?plan=yearly
   with plan=yearly or plan=monthly. They have their own path because the Google
   Play app opens links to the home page, and it can't sell anything: /get-pro is
   left out of the links it handles, so it opens in the browser even on a phone
   with the app (android/README.md).

   Signing in can leave the page (the Google redirect, an email confirmation
   link), so the choice is also kept in localStorage for an hour, then picked up
   once the person is signed in (App.tsx). */

import type { BillingInterval } from './plan';

const KEY = 'dw_checkout_intent';
const MAX_AGE_MS = 60 * 60 * 1000;

export const GET_PRO_PATH = '/get-pro';

export const getProLink = (interval: BillingInterval) => `${GET_PRO_PATH}?plan=${interval}`;

/** The plan a Get Pro link asks for, or null when it isn't one. A link without
    a valid plan= gets yearly. `/?checkout=pro` is the older form. */
export function intentFromUrl({ pathname, search }: { pathname: string; search: string }): BillingInterval | null {
  const params = new URLSearchParams(search);
  if (pathname.replace(/\/+$/, '') !== GET_PRO_PATH && params.get('checkout') !== 'pro') return null;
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
