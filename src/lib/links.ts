/* Links from DailyWins to our own websites (ibexoft.com and jawaid.dev),
   tagged with UTM parameters so their analytics can tell which part of the app
   each visit came from. These links use rel="noopener" without "noreferrer":
   the sites are ours, so the referrer is kept for attribution. */

import { isPlayBuild } from './playBuild';

export const SUPPORT_EMAIL = 'support@ibexoft.com';

/** Why the link exists: reaching support, the legal pages, or the "Developed by" / "Powered by" credit. */
export type LinkCampaign = 'support' | 'credit' | 'legal';

/** Where in DailyWins the link sits; becomes utm_content. */
export type LinkPlacement =
  | 'auth-signin'
  | 'auth-signup'
  | 'profile'
  | 'timeline'
  | 'pro-sheet'
  | 'page-footer'
  | 'browser-extension';

/** The DailyWins page on ibexoft.com, at its prices. Never link to it in the
    Google Play app: it leads to a checkout (lib/playBuild.ts). */
export const PRICING_URL = 'https://ibexoft.com/products/dailywins/#pricing';

export const IBEXOFT_CONTACT_PATH = '/contact/';

/* DailyWins has no legal pages of its own: the Ibexoft privacy policy, terms
   and refund policy cover every Ibexoft product, DailyWins included. The old
   /privacy, /terms and /refund paths redirect there (netlify.toml). */
export const IBEXOFT_PRIVACY_PATH = '/privacy-policy/';
export const IBEXOFT_TERMS_PATH = '/terms-and-conditions/';
export const IBEXOFT_REFUND_PATH = '/refund-policy/';

function taggedUrl(origin: string, path: string, campaign: LinkCampaign, placement: LinkPlacement): string {
  const url = new URL(path, origin);
  url.searchParams.set('utm_source', 'dailywins');
  // "referral" lands in GA4's Referral channel; a custom medium would show as Unassigned.
  url.searchParams.set('utm_medium', 'referral');
  url.searchParams.set('utm_campaign', campaign);
  url.searchParams.set('utm_content', placement);
  return url.toString();
}

export function ibexoftUrl(path: string, campaign: LinkCampaign, placement: LinkPlacement): string {
  return taggedUrl('https://ibexoft.com', path, campaign, placement);
}

/** A legal page. In the Google Play app, ?view=app asks ibexoft.com for the
    policy text alone: its site menu leads to pages with a checkout, which
    Google Play doesn't allow (lib/playBuild.ts). */
export function legalUrl(path: string, placement: LinkPlacement): string {
  const url = new URL(ibexoftUrl(path, 'legal', placement));
  if (isPlayBuild()) url.searchParams.set('view', 'app');
  return url.toString();
}

export function jawaidUrl(placement: LinkPlacement): string {
  return taggedUrl('https://jawaid.dev', '/', 'credit', placement);
}
