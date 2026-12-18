/* The Google Play app is a Trusted Web Activity (TWA): a thin Android shell
   that opens this same site full screen in Chrome (see android/README.md).

   Google Play's Payments policy lets an app be "consumption-only": people
   can use a plan they bought elsewhere, but the app itself may not sell
   digital goods or link to a non-Play checkout. So inside the Play app we
   hide every way into the Paddle checkout (the Pricing link and page, the
   ?checkout=pro sign-in flow and the checkout-success page). Paid users who
   subscribed on the website still get their plan, because entitlement lives
   on the account, not the device.

   How the app is recognised:
   - The TWA opens `/?source=play` (startUrl in android/twa-manifest.json).
   - Chrome also sets document.referrer to android-app://<package> on the
     first navigation from the app.
   Either sets a sessionStorage flag, which survives in-app navigation and
   the Google sign-in redirect. sessionStorage, not localStorage, because a
   TWA shares storage with Chrome: a persistent flag would also hide pricing
   from the same person browsing the website in Chrome. */

export const PLAY_PACKAGE_ID = 'com.ibexoft.dailywins';
export const PLAY_SOURCE_PARAM = 'play';
const STORAGE_KEY = 'dw:play-build';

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
  cached = fromPlay || readFlag();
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
