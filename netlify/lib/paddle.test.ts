import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hasProPrice, isOurs, profileUpdate, shouldApply, verifySignature } from './paddle';
import type { PaddleEvent, ProfileUpdate } from './paddle';

const SECRET = 'pdl_ntfset_test';
const NOW = 1_797_900_000;
const sign = (body: string, ts = NOW, secret = SECRET) =>
  crypto.createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex');

describe('verifySignature', () => {
  const body = '{"event_type":"subscription.created"}';

  it('accepts a signature over "<ts>:<body>", including during secret rotation', () => {
    expect(verifySignature(body, `ts=${NOW};h1=${sign(body)}`, SECRET, NOW + 2)).toBe(true);
    expect(verifySignature(body, `ts=${NOW};h1=${sign(body, NOW, 'old')};h1=${sign(body)}`, SECRET, NOW)).toBe(true);
  });

  it('rejects a changed body, a wrong secret, a replay and malformed headers', () => {
    expect(verifySignature(body + ' ', `ts=${NOW};h1=${sign(body)}`, SECRET, NOW)).toBe(false);
    expect(verifySignature(body, `ts=${NOW};h1=${sign(body, NOW, 'other')}`, SECRET, NOW)).toBe(false);
    expect(verifySignature(body, `ts=${NOW};h1=${sign(body)}`, SECRET, NOW + 3600)).toBe(false);
    for (const header of [undefined, '', 'h1=abc', `ts=${NOW}`, `ts=x;h1=${sign(body)}`, `ts=${NOW};h1=zz`]) {
      expect(verifySignature(body, header, SECRET, NOW)).toBe(false);
    }
  });
});

const USER = '3f1c2b7a-0d5e-4c56-9a53-6a1f0c3f9b11';
const event = (data: Partial<PaddleEvent['data']> = {}, rest: Partial<PaddleEvent> = {}): PaddleEvent => ({
  event_id: 'evt_1',
  event_type: 'subscription.updated',
  occurred_at: '2026-12-22T10:00:00.000Z',
  data: {
    id: 'sub_1',
    status: 'active',
    customer_id: 'ctm_1',
    custom_data: { userId: USER },
    items: [{ price: { id: 'pri_month' } }],
    current_billing_period: { ends_at: '2027-01-22T10:00:00.000Z' },
    scheduled_change: null,
    ...data,
  },
  ...rest,
});
const update = (e: PaddleEvent) => profileUpdate(e) as ProfileUpdate;

describe('profileUpdate', () => {
  it('turns Pro on for an active subscription', () => {
    expect(update(event())).toMatchObject({
      id: USER,
      subscription_plan: 'pro',
      subscription_status: 'active',
      paddle_subscription_id: 'sub_1',
      current_period_ends_at: '2027-01-22T10:00:00.000Z',
      cancel_at: null,
    });
  });

  it('keeps Pro on while a payment is retried and until a scheduled cancellation', () => {
    expect(update(event({ status: 'past_due' }))).toMatchObject({ subscription_plan: 'pro', subscription_status: 'past_due' });
    expect(
      update(event({ scheduled_change: { action: 'cancel', effective_at: '2027-01-22T10:00:00.000Z' } }))
    ).toMatchObject({ subscription_plan: 'pro', cancel_at: '2027-01-22T10:00:00.000Z' });
  });

  it('turns Pro off once canceled or paused', () => {
    for (const status of ['canceled', 'paused']) {
      expect(update(event({ status, current_billing_period: null }))).toMatchObject({
        subscription_plan: 'free',
        subscription_status: 'cancelled',
      });
    }
  });

  it('skips other event types and unknown users', () => {
    expect(update(event({}, { event_type: 'transaction.completed' }))).toHaveProperty('skip');
    expect(update(event({ custom_data: null }))).toHaveProperty('skip');
    expect(update(event({ custom_data: { userId: 'nope' } }))).toHaveProperty('skip');
  });
});

const stored = { subscription_status: 'active', paddle_subscription_id: 'sub_1', paddle_event_at: '2026-12-22T10:00:00Z' };

describe('isOurs', () => {
  const PRICES = ['pri_month', 'pri_year'];
  const ours = (e: PaddleEvent, row: typeof stored | null) => isOurs(row, update(e), hasProPrice(e, PRICES));
  const otherPrice = { items: [{ price: { id: 'pri_other' } }] };

  it("ignores other products' subscriptions", () => {
    expect(ours(event(), null)).toBe(true);
    expect(ours(event(otherPrice), null)).toBe(false);
    expect(ours(event({ ...otherPrice, id: 'sub_9' }), stored)).toBe(false);
  });

  it('keeps following a subscriber whose price is no longer on sale', () => {
    expect(ours(event({ ...otherPrice, status: 'canceled' }), stored)).toBe(true);
  });
});

describe('shouldApply', () => {
  it('ignores events delivered out of order', () => {
    expect(shouldApply(stored, update(event({}, { occurred_at: '2026-12-22T09:59:00Z' })))).toBe(false);
    expect(shouldApply(stored, update(event({}, { occurred_at: '2026-12-22T10:01:00Z' })))).toBe(true);
    expect(shouldApply(null, update(event()))).toBe(true);
  });

  it('does not let the end of an old subscription switch off a newer one', () => {
    const later = { occurred_at: '2026-12-23T00:00:00Z' };
    expect(shouldApply(stored, update(event({ id: 'sub_0', status: 'canceled' }, later)))).toBe(false);
    expect(shouldApply(stored, update(event({ id: 'sub_2' }, later)))).toBe(true);
    const late = { occurred_at: '2026-12-01T00:00:00Z' };
    expect(shouldApply(stored, update(event({ id: 'sub_0' }, late)))).toBe(false);
  });
});
