import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearIntent, getProLink, intentFromUrl, readIntent, saveIntent, stripCheckoutParams } from './checkoutIntent';

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('intentFromUrl', () => {
  const read = (url: string) => intentFromUrl(new URL(url, 'https://dailywins.ibexoft.com'));

  it('reads the plan from a Get Pro link, defaulting to yearly', () => {
    expect(read(getProLink('monthly'))).toBe('monthly');
    expect(read(getProLink('yearly'))).toBe('yearly');
    expect(read('/get-pro/?utm_source=ibexoft')).toBe('yearly');
    expect(read('/?auth=signup&checkout=pro&plan=monthly')).toBe('monthly');
  });

  it('ignores every other link', () => {
    expect(read('/?auth=signup')).toBeNull();
    expect(read('/?plan=monthly')).toBeNull();
    expect(read('/pricing')).toBeNull();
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
