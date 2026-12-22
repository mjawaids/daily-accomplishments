/* Pure parts of the Paddle webhook (netlify/functions/paddle-webhook.ts):
   signature check and mapping a subscription event onto a `profiles` row. */

import crypto from 'node:crypto';

/** Paddle signs each delivery attempt afresh, so an old timestamp is a replay. */
const MAX_SIGNATURE_AGE_S = 300;

/** Verifies `Paddle-Signature: ts=<unix>;h1=<hex>[;h1=<hex>]`, an HMAC-SHA256 of
    `<ts>:<raw body>`. More than one h1 is sent while a secret is rotated.
    https://developer.paddle.com/webhooks/about/signature-verification/ */
export function verifySignature(
  rawBody: string,
  header: string | undefined,
  secret: string,
  nowSeconds: number = Date.now() / 1000
): boolean {
  if (!header) return false;
  const parts = header.split(';').map((p) => p.trim().split('=') as [string, string | undefined]);
  const ts = parts.find(([k]) => k === 'ts')?.[1];
  if (!ts || !(Math.abs(nowSeconds - Number(ts)) <= MAX_SIGNATURE_AGE_S)) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${ts}:${rawBody}`).digest();
  return parts.some(([k, v]) => {
    if (k !== 'h1' || !v) return false;
    const given = Buffer.from(v, 'hex');
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
}

export interface PaddleEvent {
  event_id: string;
  event_type: string;
  occurred_at: string;
  data: {
    id: string;
    status?: string;
    customer_id?: string;
    custom_data?: { userId?: unknown } | null;
    items?: Array<{ price?: { id?: string } }>;
    current_billing_period?: { ends_at?: string } | null;
    scheduled_change?: { action?: string; effective_at?: string } | null;
  };
}

export interface ProfileUpdate {
  id: string;
  subscription_plan: 'free' | 'pro';
  subscription_status: 'active' | 'past_due' | 'cancelled';
  paddle_customer_id: string | null;
  paddle_subscription_id: string;
  current_period_ends_at: string | null;
  cancel_at: string | null;
  paddle_event_at: string;
  updated_at: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whether the subscription is for one of the Pro prices on sale now. */
export function hasProPrice(event: PaddleEvent, proPriceIds: string[]): boolean {
  return !!event.data.items?.some((i) => i.price?.id && proPriceIds.includes(i.price.id));
}

/** The profile a subscription event leads to, or why it is not one to handle.
    It may still be another product's: see `isOurs`. */
export function profileUpdate(event: PaddleEvent): ProfileUpdate | { skip: string } {
  if (!event.event_type.startsWith('subscription.')) return { skip: 'not a subscription event' };
  const sub = event.data;
  const userId = sub.custom_data?.userId;
  if (typeof userId !== 'string' || !UUID.test(userId)) return { skip: 'no userId in custom_data' };

  // Paddle keeps a subscription `active` until a scheduled cancellation takes
  // effect, so `canceled` really is the end of access.
  const status =
    sub.status === 'active' || sub.status === 'trialing'
      ? 'active'
      : sub.status === 'past_due'
        ? 'past_due'
        : 'cancelled';
  const change = sub.scheduled_change;
  return {
    id: userId,
    subscription_plan: status === 'cancelled' ? 'free' : 'pro',
    subscription_status: status,
    paddle_customer_id: sub.customer_id ?? null,
    paddle_subscription_id: sub.id,
    current_period_ends_at: sub.current_billing_period?.ends_at ?? null,
    cancel_at: change?.action === 'cancel' ? (change.effective_at ?? null) : null,
    paddle_event_at: event.occurred_at,
    updated_at: new Date().toISOString(),
  };
}

export interface StoredProfile {
  subscription_status: string | null;
  paddle_subscription_id: string | null;
  paddle_event_at: string | null;
}

/** The Paddle account also sells other Ibexoft products, and every webhook
    destination gets all of their events, so the price ID has to match. A
    subscription already on the profile stays ours whatever its price: after a
    price change, earlier subscribers keep the old price ID, and their
    cancellations still have to turn Pro off. */
export function isOurs(stored: StoredProfile | null, next: ProfileUpdate, proPrice: boolean): boolean {
  return proPrice || stored?.paddle_subscription_id === next.paddle_subscription_id;
}

/** Whether `next` should replace what is stored. */
export function shouldApply(stored: StoredProfile | null, next: ProfileUpdate): boolean {
  if (!stored?.paddle_subscription_id) return true;
  const notOlder = !stored.paddle_event_at || Date.parse(stored.paddle_event_at) <= Date.parse(next.paddle_event_at);
  if (stored.paddle_subscription_id === next.paddle_subscription_id) return notOlder;
  // A different subscription: neither the end of an old one nor a late event
  // from it may replace a newer one that is still paid for.
  const storedLive = stored.subscription_status === 'active' || stored.subscription_status === 'past_due';
  return !storedLive || (next.subscription_plan === 'pro' && notOlder);
}
