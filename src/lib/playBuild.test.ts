import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initPlayBuild, isPlayBuild, resetPlayBuildForTests } from './playBuild';

function stubPage(search: string, referrer = '', { installed = false, standalone = false, android = true } = {}) {
  const store = new Map<string, string>();
  const local = new Map<string, string>(installed ? [['dw:play-installed', '1']] : []);
  vi.stubGlobal('window', {
    location: { search },
    sessionStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
    localStorage: {
      getItem: (k: string) => local.get(k) ?? null,
      setItem: (k: string, v: string) => void local.set(k, v),
    },
    navigator: { userAgent: android ? 'Mozilla/5.0 (Linux; Android 15)' : 'Mozilla/5.0 (Windows NT 10.0)' },
    matchMedia: () => ({ matches: standalone }),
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

  it('is true for a fresh page in the app window, with no param, referrer or session', () => {
    stubPage('', '', { installed: true, standalone: true });
    expect(isPlayBuild()).toBe(true);
  });

  it('is false in a browser tab, or off Android, where the app has run before', () => {
    stubPage('', '', { installed: true, standalone: false });
    expect(isPlayBuild()).toBe(false);
    resetPlayBuildForTests();
    stubPage('', '', { installed: true, standalone: true, android: false });
    expect(isPlayBuild()).toBe(false);
    resetPlayBuildForTests();
    stubPage('', '', { installed: false, standalone: true });
    expect(isPlayBuild()).toBe(false);
  });

  it('ignores other apps and other source values', () => {
    stubPage('?source=newsletter', 'android-app://com.example.other/');
    initPlayBuild();
    expect(isPlayBuild()).toBe(false);
  });
});
