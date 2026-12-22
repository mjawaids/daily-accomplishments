/* Paddle webhook: keeps `profiles` in step with each DailyWins Pro
   subscription. Subscribe it to the subscription.* events (WEBHOOK_SETUP.md).

   A non-2xx answer makes Paddle retry, so only problems a retry can fix (or
   that need someone to look) return one. */

import type { Handler } from '@netlify/functions';
import { createClient } from '@supabase/supabase-js';
import { hasProPrice, isOurs, profileUpdate, shouldApply, verifySignature } from '../lib/paddle';
import type { PaddleEvent, StoredProfile } from '../lib/paddle';

/** Tries at saving one event when others for the same account land meanwhile. */
const MAX_TRIES = 3;

const reply = (statusCode: number, body: Record<string, unknown>) => ({ statusCode, body: JSON.stringify(body) });

export const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Method not allowed' });

  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const monthly = process.env.VITE_PADDLE_PRICE_PRO_MONTHLY;
  const yearly = process.env.VITE_PADDLE_PRICE_PRO_YEARLY;
  if (!secret || !supabaseUrl || !serviceKey || !monthly || !yearly) {
    console.error('[paddle-webhook] missing required environment variables');
    return reply(500, { error: 'Missing environment configuration' });
  }

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body || '', 'base64').toString('utf8')
    : event.body || '';
  if (!verifySignature(rawBody, event.headers['paddle-signature'], secret)) {
    console.error('[paddle-webhook] invalid signature');
    return reply(401, { error: 'Invalid signature' });
  }

  let paddleEvent: PaddleEvent;
  try {
    paddleEvent = JSON.parse(rawBody);
  } catch {
    return reply(400, { error: 'Invalid JSON' });
  }

  const label = `${paddleEvent.event_type} (${paddleEvent.event_id})`;
  const next = profileUpdate(paddleEvent);
  if ('skip' in next) {
    console.log(`[paddle-webhook] skipped ${label}: ${next.skip}`);
    return reply(200, { processed: false, reason: next.skip });
  }

  const proPrice = hasProPrice(paddleEvent, [monthly, yearly]);
  const supabase = createClient(supabaseUrl, serviceKey, { db: { schema: 'dailywins_test' } });
  for (let i = 0; i < MAX_TRIES; i++) {
    const { data, error: readError } = await supabase
      .from('profiles')
      .select('subscription_status, paddle_subscription_id, paddle_event_at')
      .eq('id', next.id)
      .maybeSingle();
    if (readError) {
      console.error(`[paddle-webhook] could not read profile for ${label}:`, readError);
      return reply(500, { error: 'Failed to read profile' });
    }
    const stored = data as StoredProfile | null;
    if (!isOurs(stored, next, proPrice)) {
      console.log(`[paddle-webhook] skipped ${label}: not a DailyWins Pro price`);
      return reply(200, { processed: false, reason: 'not a DailyWins Pro price' });
    }
    if (!shouldApply(stored, next)) {
      console.log(`[paddle-webhook] skipped ${label}: superseded`);
      return reply(200, { processed: false, reason: 'superseded' });
    }

    // Paddle sends events in parallel, so write only over the row just read: an
    // older event must not land on top of a newer one. Accounts older than the
    // signup trigger have no row yet.
    const table = supabase.from('profiles');
    const { data: written, error: writeError } = !stored
      ? await table.insert(next).select('id')
      : !stored.paddle_event_at
        ? await table.update(next).eq('id', next.id).is('paddle_event_at', null).select('id')
        : await table.update(next).eq('id', next.id).eq('paddle_event_at', stored.paddle_event_at).select('id');
    if (writeError?.code === '23503') {
      // The account was deleted. Retrying can't help.
      console.error(`[paddle-webhook] no account for ${label}; cancel this subscription in Paddle`);
      return reply(200, { processed: false, reason: 'no such user' });
    }
    // 23505: another event created the row first.
    if (writeError && writeError.code !== '23505') {
      console.error(`[paddle-webhook] could not save ${label}:`, writeError);
      return reply(500, { error: 'Failed to save subscription' });
    }
    if (!writeError && written?.length) {
      console.log(`[paddle-webhook] applied ${label}: ${next.subscription_plan}/${next.subscription_status}`);
      return reply(200, { processed: true });
    }
  }
  console.error(`[paddle-webhook] ${label} kept colliding with other events`);
  return reply(500, { error: 'Profile changed while saving' });
};
