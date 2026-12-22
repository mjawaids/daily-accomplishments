/* The webhook function end to end, against an in-memory `profiles` table. Kept
   out of netlify/functions, where every file is deployed as a function. */
import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HandlerContext, HandlerEvent, HandlerResponse } from '@netlify/functions';

type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({
  rows: new Map<string, Record<string, unknown>>(),
  /** Runs once, between the function's read and its write. */
  meanwhile: null as null | (() => void),
}));

vi.mock('@supabase/supabase-js', () => {
  const from = () => {
    const filters: Array<[string, unknown]> = [];
    let write: { kind: 'insert' | 'update'; row: Row } | null = null;
    const matching = () => [...db.rows.values()].filter((r) => filters.every(([k, v]) => (r[k] ?? null) === v));
    const run = () => {
      if (!write) return { data: matching(), error: null };
      if (write.kind === 'insert') {
        if (db.rows.has(write.row.id as string)) return { data: null, error: { code: '23505' } };
        db.rows.set(write.row.id as string, write.row);
        return { data: [write.row], error: null };
      }
      const hit = matching();
      for (const r of hit) Object.assign(r, write.row);
      return { data: hit, error: null };
    };
    const filter = (k: string, v: unknown) => (filters.push([k, v]), query);
    const query = {
      select: () => query,
      insert: (row: Row) => ((write = { kind: 'insert', row }), query),
      update: (row: Row) => ((write = { kind: 'update', row }), query),
      eq: filter,
      is: filter,
      maybeSingle: async () => {
        const found = matching()[0];
        const data = found ? { ...found } : null;
        db.meanwhile?.();
        db.meanwhile = null;
        return { data, error: null };
      },
      then: (done: (r: unknown) => void) => done(run()),
    };
    return query;
  };
  return { createClient: () => ({ from }) };
});

import { handler } from '../functions/paddle-webhook';

const USER = '3f1c2b7a-0d5e-4c56-9a53-6a1f0c3f9b11';
const SECRET = 'pdl_ntfset_test';

async function send(data: Row, occurred_at: string, secret = SECRET) {
  const body = JSON.stringify({
    event_id: 'evt_1',
    event_type: 'subscription.updated',
    occurred_at,
    data: { id: 'sub_1', status: 'active', custom_data: { userId: USER }, items: [{ price: { id: 'pri_month' } }], ...data },
  });
  const ts = Math.floor(Date.now() / 1000);
  const h1 = crypto.createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex');
  const event = { httpMethod: 'POST', body, headers: { 'paddle-signature': `ts=${ts};h1=${h1}` } };
  const res = (await handler(event as unknown as HandlerEvent, {} as HandlerContext, () => {})) as HandlerResponse;
  return { status: res.statusCode, ...JSON.parse(res.body || '{}') };
}

describe('paddle-webhook', () => {
  beforeEach(() => {
    vi.stubEnv('PADDLE_WEBHOOK_SECRET', SECRET);
    vi.stubEnv('VITE_SUPABASE_URL', 'http://db.test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service');
    vi.stubEnv('VITE_PADDLE_PRICE_PRO_MONTHLY', 'pri_month');
    vi.stubEnv('VITE_PADDLE_PRICE_PRO_YEARLY', 'pri_year');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    db.rows.clear();
    db.meanwhile = null;
  });

  it('turns Pro on for accounts with and without a profile row', async () => {
    expect(await send({}, '2026-12-22T10:00:00Z')).toMatchObject({ status: 200, processed: true });
    expect(db.rows.get(USER)).toMatchObject({ subscription_plan: 'pro' });
    db.rows.set(USER, { id: USER, subscription_plan: 'free', subscription_status: 'free' });
    expect(await send({}, '2026-12-22T10:00:00Z')).toMatchObject({ processed: true });
    expect(db.rows.get(USER)).toMatchObject({ subscription_plan: 'pro' });
  });

  it('changes nothing on a wrong signature or another product', async () => {
    expect((await send({}, '2026-12-22T10:00:00Z', 'wrong')).status).toBe(401);
    expect(await send({ items: [{ price: { id: 'pri_other' } }] }, '2026-12-22T10:00:00Z')).toMatchObject({ processed: false });
    expect(db.rows.size).toBe(0);
  });

  it('turns Pro off for a subscriber whose price is no longer on sale', async () => {
    await send({}, '2026-12-22T10:00:00Z');
    vi.stubEnv('VITE_PADDLE_PRICE_PRO_MONTHLY', 'pri_month_v2');
    await send({ status: 'canceled' }, '2027-01-22T10:00:00Z');
    expect(db.rows.get(USER)).toMatchObject({ subscription_plan: 'free', subscription_status: 'cancelled' });
  });

  it('does not write an older event over a newer one that landed meanwhile', async () => {
    await send({}, '2026-12-22T10:00:00Z');
    db.meanwhile = () =>
      Object.assign(db.rows.get(USER)!, {
        subscription_plan: 'free',
        subscription_status: 'cancelled',
        paddle_event_at: '2026-12-22T12:00:00Z',
      });
    expect(await send({ status: 'past_due' }, '2026-12-22T11:00:00Z')).toMatchObject({ processed: false, reason: 'superseded' });
    expect(db.rows.get(USER)).toMatchObject({ subscription_plan: 'free' });
  });
});
