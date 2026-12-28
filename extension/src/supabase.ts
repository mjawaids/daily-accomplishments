/* The Supabase client for the extension. The build swaps it in for the web
   app's src/lib/supabase.ts (see ../vite.config.ts), so shared code such as
   categories.ts and plan.ts uses this one.

   The session is kept in chrome.storage.local, which both the popup and the
   service worker can read. Nothing runs between uses, so tokens are refreshed
   when they are needed instead of on a timer. */
import { createClient } from '@supabase/supabase-js';
import type { User } from '@supabase/supabase-js';

export type { Database } from '../../src/lib/supabase';

export const SESSION_KEY = 'dw_session';

const storage = {
  async getItem(key: string): Promise<string | null> {
    const value = (await chrome.storage.local.get(key))[key];
    return typeof value === 'string' ? value : null;
  },
  async setItem(key: string, value: string): Promise<void> {
    await chrome.storage.local.set({ [key]: value });
  },
  async removeItem(key: string): Promise<void> {
    await chrome.storage.local.remove(key);
  },
};

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
  auth: {
    storage,
    storageKey: SESSION_KEY,
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

/** Who is signed in, read from storage alone so it also works offline. A
    session the server has ended is removed from storage by refreshSession(). */
export async function storedUser(): Promise<User | null> {
  try {
    const raw = await storage.getItem(SESSION_KEY);
    return raw ? ((JSON.parse(raw) as { user?: User }).user ?? null) : null;
  } catch {
    return null;
  }
}

/** Signs this browser out at once, even offline, and returns the token for
    revokeSession(). supabase.auth.signOut() would ask the server first. */
export async function forgetSession(): Promise<string | undefined> {
  const raw = await storage.getItem(SESSION_KEY);
  await storage.removeItem(SESSION_KEY);
  return raw ? (JSON.parse(raw) as { access_token?: string }).access_token : undefined;
}

/** Ends this browser's session on the server too, if it can be reached. */
export async function revokeSession(token: string): Promise<void> {
  try {
    await supabase.auth.admin.signOut(token, 'local');
  } catch {
    /* offline: the session stays open on the server, but its tokens are gone from here */
  }
}

/** Makes sure the access token is fresh. False when there is no session, or the
    server can't be reached to renew it. The lock keeps the popup and the
    service worker from spending the same refresh token at once. */
export async function refreshSession(): Promise<boolean> {
  return await navigator.locks.request('dw-session', async () => {
    const { data } = await supabase.auth.getSession();
    return !!data.session;
  });
}
