/* Continue with Google. The browser closes the popup when the Google window
   takes the focus, so the service worker runs this and leaves the result in
   storage for the popup. */
import { supabase } from './supabase';

export const AUTH_ERROR_KEY = 'dw_auth_error';
export const GOOGLE_MESSAGE = 'dw-google-sign-in';

/** The sign-in code in the address Google sign-in returned to. */
export function codeFromRedirect(redirect: string): string {
  const url = new URL(redirect);
  const hash = new URLSearchParams(url.hash.slice(1));
  const code = url.searchParams.get('code');
  if (code) return code;
  throw new Error(
    url.searchParams.get('error_description') || hash.get('error_description') || 'Google sign-in did not finish. Please try again.'
  );
}

/** Resolves true once signed in, false when the person closed the window. */
export async function signInWithGoogle(): Promise<boolean> {
  await chrome.storage.session.remove(AUTH_ERROR_KEY);
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: chrome.identity.getRedirectURL(),
        skipBrowserRedirect: true,
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error) throw error;
    const redirect = await chrome.identity.launchWebAuthFlow({ url: data.url, interactive: true });
    if (!redirect) return false;
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(codeFromRedirect(redirect));
    if (exchangeError) throw exchangeError;
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // Chrome's and Edge's wording for a closed window.
    if (/did not approve|cancell?ed/i.test(message)) return false;
    console.error('Google sign-in failed:', message);
    await chrome.storage.session.set({ [AUTH_ERROR_KEY]: message });
    return false;
  }
}
