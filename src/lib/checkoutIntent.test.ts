import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearIntent, intentFromSearch, readIntent, saveIntent, stripCheckoutParams } from './checkoutIntent';

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('intentFromSearch', () => {
  it('reads the plan from a Get Pro link, defaulting to yearly', () => {
    expect(intentFromSearch('?auth=signup&checkout=pro&plan=monthly')).toBe('monthly');
    expect(intentFromSearch('?auth=signup&checkout=pro&plan=yearly')).toBe('yearly');
    expect(intentFromSearch('?auth=signin&checkout=pro')).toBe('yearly');
  });

  it('ignores every other link', () => {
    expect(intentFromSearch('?auth=signup')).toBeNull();
    expect(intentFromSearch('?plan=monthly')).toBeNull();
  });
});

it('strips only the checkout parameters', () => {
  expect(stripCheckoutParams('?auth=signup&checkout=pro&plan=yearly&utm_source=ibexoft')).toBe('?utm_source=ibexoft');
  expect(stripCheckoutParams('?checkout=pro')).toBe('');
});

describe('stored intent', () => {
  it('survives a sign-in redirect for an hour', () => {
    saveIntent('monthly', 0);
    expect(readIntent(59 * 60 * 1000)).toBe('monthly');
    expect(readIntent(61 * 60 * 1000)).toBeNull();
  });

  it('is gone once cleared', () => {
    saveIntent('yearly');
    clearIntent();
    expect(readIntent()).toBeNull();
  });
});
