/* Links out of the popup, tagged so analytics can tell extension visits apart. */
import { getProLink } from '../../src/lib/checkoutIntent';

const APP = 'https://dailywins.ibexoft.com';

export type AppLinkPlacement = 'open-app' | 'sign-up' | 'get-pro';

function appUrl(path: string, placement: AppLinkPlacement): string {
  const url = new URL(path, APP);
  url.searchParams.set('utm_source', 'browser-extension');
  url.searchParams.set('utm_medium', 'referral');
  url.searchParams.set('utm_campaign', 'extension');
  url.searchParams.set('utm_content', placement);
  return url.toString();
}

export const OPEN_APP_URL = appUrl('/', 'open-app');
export const SIGN_UP_URL = appUrl('/?auth=signup', 'sign-up');
export const GET_PRO_URL = appUrl(getProLink('yearly'), 'get-pro');
