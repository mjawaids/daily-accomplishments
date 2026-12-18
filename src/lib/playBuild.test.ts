import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initPlayBuild, isPlayBuild, resetPlayBuildForTests } from './playBuild';

function stubPage(search: string, referrer = '') {
  const store = new Map<string, string>();
  vi.stubGlobal('window', {
    location: { search },
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
  vi.stubGlobal('document', { referrer });
  return store;
}

describe('isPlayBuild', () => {
  beforeEach(() => resetPlayBuildForTests());
  afterEach(() => vi.unstubAllGlobals());

  it('is false on the plain website', () => {
    stubPage('');
    initPlayBuild();
    expect(isPlayBuild()).toBe(false);
  });

  it('is true when the app opens /?source=play, and remembers it for the session', () => {
    const store = stubPage('?source=play');
    initPlayBuild();
    expect(isPlayBuild()).toBe(true);
    expect(store.get('dw:play-build')).toBe('1');

    // Later navigation (no param) in the same tab keeps the flag.
    resetPlayBuildForTests();
    (window as unknown as { location: { search: string } }).location.search = '';
    initPlayBuild();
    expect(isPlayBuild()).toBe(true);
  });

  it('is true when Chrome reports the app as the referrer', () => {
    stubPage('', 'android-app://com.ibexoft.dailywins/');
    initPlayBuild();
    expect(isPlayBuild()).toBe(true);
  });

  it('ignores other apps and other source values', () => {
    stubPage('?source=newsletter', 'android-app://com.example.other/');
    initPlayBuild();
    expect(isPlayBuild()).toBe(false);
  });
});
