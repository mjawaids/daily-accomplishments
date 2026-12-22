/* The Google Play app is a Trusted Web Activity (TWA): a thin Android shell
   that opens this same site full screen in Chrome (see android/README.md).

   Google Play's Payments policy lets an app be "consumption-only": people
   can use a plan they bought elsewhere, but the app itself may not sell
   digital goods or link to a non-Play checkout, or to a page that leads to
   one. So inside the Play app we hide every way into the Paddle checkout (the
   Pricing link and page, prices and buttons in the Pro sheet, the ?checkout=pro
   flow and the checkout-success page), open the ibexoft.com policies without
   their site menu, and don't link to our other sites (lib/links.ts). Paid users who
   subscribed on the website still get their plan, because entitlement lives
   on the account, not the device.

   How the app is recognised:
   - The TWA opens `/?source=play` (startUrl in android/twa-manifest.json).
   - Chrome also sets document.referrer to android-app://<package> on the
     first navigation from the app.
   Either sets a sessionStorage flag, which survives in-app navigation and
   the Google sign-in redirect. sessionStorage, not localStorage, because a
   TWA shares storage with Chrome: a persistent flag alone would also hide
   pricing from the same person browsing the website in Chrome.

   A page the app opens some other way (a notification tap, a restored task)
   can arrive with neither signal and no session. So the app also leaves a
   persistent "installed here" mark, which counts only on Android when the page
   runs in its own window (display-mode: standalone) rather than a browser tab.
   Someone who has both the Play app and the installed website sees no prices
   in either; the website in a browser tab still shows them. */

export const PLAY_PACKAGE_ID = 'com.ibexoft.dailywins';
export const PLAY_SOURCE_PARAM = 'play';
const STORAGE_KEY = 'dw:play-build';
const INSTALLED_KEY = 'dw:play-installed';

let cached: boolean | null = null;

function readFlag(): boolean {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeFlag(): void {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // Storage blocked: the in-memory cache still covers this page load.
  }
  try {
    window.localStorage.setItem(INSTALLED_KEY, '1');
  } catch {
    // Same.
  }
}

/** A standalone window on an Android device where the Play app has run. */
function inInstalledApp(): boolean {
  try {
    return (
      window.localStorage.getItem(INSTALLED_KEY) === '1' &&
      /Android/i.test(window.navigator.userAgent) &&
      window.matchMedia('(display-mode: standalone)').matches
    );
  } catch {
    return false;
  }
}

/** True when the page arrived from the Play app on this load. */
function arrivedFromPlay(): boolean {
  try {
    const params = new URLSearchParams(window.location?.search ?? '');
    if (params.get('source') === PLAY_SOURCE_PARAM) return true;
    return (document?.referrer ?? '').startsWith(`android-app://${PLAY_PACKAGE_ID}`);
  } catch {
    return false;
  }
}

/** Idempotent. Call once at startup, before the app renders. */
export function initPlayBuild(): void {
  if (typeof window === 'undefined') return;
  const fromPlay = arrivedFromPlay();
  if (fromPlay) writeFlag();
  cached = fromPlay || readFlag() || inInstalledApp();
}

/** True inside the Google Play app. Never true on the website. */
export function isPlayBuild(): boolean {
  if (typeof window === 'undefined') return false;
  if (cached === null) initPlayBuild();
  return cached === true;
}

/** Test hook: forget the cached answer. */
export function resetPlayBuildForTests(): void {
  cached = null;
}
