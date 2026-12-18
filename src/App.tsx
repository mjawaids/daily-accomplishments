import { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Routes, Route } from 'react-router-dom';
import { supabase } from './lib/supabase';
import { clearPushAliasIfStale, logoutPush } from './lib/onesignal';
import { UpdateBanner } from './components/UpdateBanner';
import { trackPageView, trackAuthEvent } from './lib/analytics';
import { Auth } from './components/dw/Auth';
import { Onboarding } from './components/dw/Onboarding';
import { hasOnboarded, isFreshSignup, markOnboarded } from './lib/onboarding';
import { WinsProvider } from './components/dw/WinsProvider';
import { AppShell } from './components/dw/AppShell';
import PrivacyPolicy from './pages/PrivacyPolicy';
import RefundPolicy from './pages/RefundPolicy';
import TermsConditions from './pages/TermsConditions';
import DeleteAccount from './pages/DeleteAccount';
import Pricing from './pages/Pricing';
import CheckoutSuccess from './pages/CheckoutSuccess';
import { openCheckout } from './lib/paddle';
import { isPlayBuild } from './lib/playBuild';
import type { User } from '@supabase/supabase-js';

/** Email sign-ups are caught in handleAuthSuccess; this catches accounts whose
    first sign-in skips the form, i.e. Google OAuth returning from its redirect. */
const needsIntro = (user: User | null | undefined) => !!user && isFreshSignup(user) && !hasOnboarded();

type AppState = 'auth' | 'app';
type AuthMode = 'signin' | 'signup';

/** Read at the moment it matters, not captured: the stale-alias cleanup can run
    long after it was requested (see clearPushAliasIfStale). */
const isSignedOut = async () => !(await supabase.auth.getSession()).data.session;

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [appState, setAppState] = useState<AppState>('auth');
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [pendingOnboarding, setPendingOnboarding] = useState(false);
  const [shouldOpenCheckout, setShouldOpenCheckout] = useState(false);
  const location = useLocation();

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
      setAppState(session?.user ? 'app' : 'auth');
      if (needsIntro(session?.user)) setPendingOnboarding(true);
      setLoading(false);
      if (!session?.user) void clearPushAliasIfStale(isSignedOut);
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAppState(session?.user ? 'app' : 'auth');
      if (needsIntro(session?.user)) setPendingOnboarding(true);
      setLoading(false);
      // Shared-device safety net. Must run here too, not only on the initial
      // getSession: plenty of sign-outs never reach handleSignOut — a session
      // expiring, a token refresh failing, or Supabase broadcasting a sign-out
      // from another tab. If the alias survived that, the next person to sign in
      // on this browser keeps receiving the previous user's reminders, and they
      // would not even reassign it: WinsProvider only calls loginPushAlias when
      // their own push_enabled is true.
      // Flag-guarded, so this is a no-op (and loads nothing) on a browser that
      // was never aliased.
      if (!session?.user) void clearPushAliasIfStale(isSignedOut);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    // ?auth=signin or ?auth=signup selects which tab the auth screen opens on
    const params = new URLSearchParams(location.search);
    const authParam = params.get('auth');
    if (authParam === 'signin' || authParam === 'signup') {
      setAuthMode(authParam as AuthMode);
    }
  }, [location.search]);

  // Preserve the Paddle "Pro" checkout flow: ?checkout=pro after auth.
  useEffect(() => {
    if (!user || !shouldOpenCheckout) return;
    (async () => {
      try {
        const env = import.meta.env as unknown as Record<string, string | undefined>;
        const priceId = env.VITE_PADDLE_PRICE_ID;
        if (priceId) {
          const options = {
            customer: { email: user.email },
            passthrough: JSON.stringify({ userId: user.id }),
            success_url: `${window.location.origin}/checkout-success`,
          } as Record<string, unknown>;
          await openCheckout(priceId, options);
        }
      } catch (err) {
        console.error('[Checkout] Error opening checkout:', err);
      } finally {
        setShouldOpenCheckout(false);
      }
    })();
  }, [user, shouldOpenCheckout]);

  const handleAuthSuccess = (mode: AuthMode) => {
    setAppState('app');
    trackAuthEvent('signin');
    if (mode === 'signup' && !hasOnboarded()) {
      setPendingOnboarding(true);
    }
    const params = new URLSearchParams(location.search);
    // Never open the Paddle checkout inside the Google Play app (lib/playBuild.ts).
    if (params.get('checkout') === 'pro' && !isPlayBuild()) setShouldOpenCheckout(true);
  };

  const handleSignOut = async () => {
    trackAuthEvent('signout');
    // Unalias this browser from the user's OneSignal push_alias BEFORE dropping
    // the session, or the device keeps receiving their reminders.
    await logoutPush();
    supabase.auth.signOut();
    // onAuthStateChange resets user + appState
  };

  const finishOnboarding = () => {
    markOnboarded();
    setPendingOnboarding(false);
  };

  // Track page views when app state changes
  useEffect(() => {
    trackPageView(appState === 'app' ? 'Daily Wins App' : 'Authentication');
  }, [appState]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  // Unauthenticated users go straight to the sign in / register screen.
  const renderHome = () => {
    if (user && pendingOnboarding) {
      return <Onboarding mode="first-run" onDone={finishOnboarding} />;
    }
    if (user) {
      // OAuth providers (e.g. Google) put the display name + photo in user_metadata.
      const meta = (user.user_metadata || {}) as Record<string, string | undefined>;
      const userName = meta.full_name || meta.name;
      const avatarUrl = meta.avatar_url || meta.picture;
      return (
        <WinsProvider
          userId={user.id}
          userEmail={user.email || ''}
          userName={userName}
          avatarUrl={avatarUrl}
          onSignOut={handleSignOut}
        >
          <AppShell />
        </WinsProvider>
      );
    }
    return <Auth onAuthSuccess={handleAuthSuccess} initialMode={authMode} />;
  };

  const playBuild = isPlayBuild();

  return (
    <>
      <UpdateBanner />
      <Routes>
        <Route path="/" element={renderHome()} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/refund" element={<RefundPolicy />} />
        <Route path="/terms" element={<TermsConditions />} />
        <Route path="/delete-account" element={<DeleteAccount />} />
        {/* The Google Play app is consumption-only, so its pricing and checkout
            routes fall through to the app itself (lib/playBuild.ts). */}
        <Route path="/pricing" element={playBuild ? renderHome() : <Pricing />} />
        <Route path="/checkout-success" element={playBuild ? renderHome() : <CheckoutSuccess />} />
        <Route path="*" element={renderHome()} />
      </Routes>
    </>
  );
}

export default App;
