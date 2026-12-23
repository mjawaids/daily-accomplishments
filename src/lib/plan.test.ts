import { describe, expect, it, vi } from 'vitest';

vi.mock('./supabase', () => ({ supabase: {} }));

import { YEARLY_PER_MONTH, YEARLY_SAVING, planFromProfile, withinFreeHistory } from './plan';

const row = {
  subscription_plan: 'pro' as const,
  subscription_status: 'active' as const,
  paddle_subscription_id: 'sub_1' as string | null,
  current_period_ends_at: '2027-01-22T00:00:00Z',
  cancel_at: null,
};

describe('planFromProfile', () => {
  it('is Free without a row, or once cancelled', () => {
    expect(planFromProfile(null).plan).toBe('free');
    expect(planFromProfile({ ...row, subscription_plan: 'free', subscription_status: 'cancelled' }).plan).toBe('free');
    expect(planFromProfile({ ...row, subscription_status: 'cancelled' }).plan).toBe('free');
  });

  it('is Pro while active, and while a failed payment is retried', () => {
    expect(planFromProfile(row)).toMatchObject({ plan: 'pro', pastDue: false, renewsAt: row.current_period_ends_at });
    expect(planFromProfile({ ...row, subscription_status: 'past_due' })).toMatchObject({ plan: 'pro', pastDue: true });
  });

  it('shows an end date instead of a renewal once cancellation is scheduled', () => {
    expect(planFromProfile({ ...row, cancel_at: '2027-01-22T00:00:00Z' })).toMatchObject({
      plan: 'pro',
      renewsAt: null,
      endsAt: '2027-01-22T00:00:00Z',
    });
  });
});

describe('free Pro (no subscription)', () => {
  const free = { ...row, paddle_subscription_id: null, current_period_ends_at: '2027-12-23T16:56:27Z' };

  it('is Pro until its date, and never renews', () => {
    expect(planFromProfile(free, Date.parse('2027-12-23T16:56:26Z'))).toEqual({
      plan: 'pro',
      pastDue: false,
      renewsAt: null,
      endsAt: free.current_period_ends_at,
      free: true,
    });
  });

  it('is Free from that date on', () => {
    expect(planFromProfile(free, Date.parse('2027-12-23T16:56:27Z')).plan).toBe('free');
  });

  it('has no end without a date', () => {
    expect(planFromProfile({ ...free, current_period_ends_at: null })).toMatchObject({ plan: 'pro', endsAt: null, free: true });
  });

  it('leaves a paid plan on when its renewal event is late', () => {
    expect(planFromProfile(row, Date.parse('2027-01-23T00:00:00Z'))).toMatchObject({ plan: 'pro', free: false });
  });
});

describe('withinFreeHistory', () => {
  it('keeps today and the 29 days before it', () => {
    const now = new Date(2026, 11, 22, 9).getTime();
    const at = (daysAgo: number, hour: number) => ({
      id: `${daysAgo}`,
      text: '',
      categoryId: '',
      ts: new Date(2026, 11, 22 - daysAgo, hour).getTime(),
    });
    expect(withinFreeHistory([at(0, 8), at(29, 0), at(30, 23)], now).map((e) => e.id)).toEqual(['0', '29']);
  });
});

it('derives the yearly saving from the prices', () => {
  expect(YEARLY_PER_MONTH).toBe('$5.00');
  expect(YEARLY_SAVING).toBe('37%');
});
