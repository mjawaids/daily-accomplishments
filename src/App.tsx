import { useCallback, useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Navigate, Routes, Route } from 'react-router-dom';
import { supabase } from './lib/supabase';
import { clearPushAliasIfStale, logoutPush } from './lib/onesignal';
import { UpdateBanner } from './components/UpdateBanner';
import { trackPageView, trackAuthEvent } from './lib/analytics';
import { Auth } from './components/dw/Auth';
import { Onboarding } from './components/dw/Onboarding';
import { hasOnboarded, isFreshSignup, markOnboarded } from './lib/onboarding';
import { WinsProvider } from './components/dw/WinsProvider';
import { AppShell } from './components/dw/AppShell';
import DeleteAccount from './pages/DeleteAccount';
import Pay from './pages/Pay';
import CheckoutSuccess from './pages/CheckoutSuccess';
import { GET_PRO_PATH, clearIntent, intentFromUrl, readIntent, saveIntent, stripCheckoutParams } from './lib/checkoutIntent';
import { proOnSale } from './lib/plan';
import type { BillingInterval } from './lib/plan';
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

/** The plan a Get Pro link asked for, if this build can sell it. Never inside the
    Google Play app (lib/playBuild.ts). */
function initialIntent(): BillingInterval | null {
  if (!proOnSale || isPlayBuild()) return null;
  const asked = intentFromUrl(window.location);
  // Kept across the Google redirect or an email confirmation link.
  if (asked) saveIntent(asked);
  return asked ?? readIntent();
}

const oldPricingTarget = (search: string) =>
  new URLSearchParams(search).has('_ptxn') ? `/pay${search}` : GET_PRO_PATH;

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [appState, setAppState] = useState<AppState>('auth');
  const [authMode, setAuthMode] = useState<AuthMode>('signin');
  const [pendingOnboarding, setPendingOnboarding] = useState(false);
  const [checkoutIntent, setCheckoutIntent] = useState(initialIntent);
  const location = useLocation();
  const navigate = useNavigate();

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
    const authParam = params.get('auth') ?? (intentFromUrl(location) ? 'signup' : null);
    if (authParam === 'signin' || authParam === 'signup') {
      setAuthMode(authParam as AuthMode);
    }
  }, [location]);

  const handleAuthSuccess = (mode: AuthMode) => {
    setAppState('app');
    trackAuthEvent('signin');
    if (mode === 'signup' && !hasOnboarded()) {
      setPendingOnboarding(true);
    }
  };

  // The old pricing address redirects here within the app, after the first render.
  useEffect(() => {
    if (intentFromUrl(location)) setCheckoutIntent(initialIntent());
  }, [location]);

  /** The checkout was opened or declined: forget the link, so a reload doesn't
      open it again. */
  const finishCheckoutIntent = useCallback(() => {
    clearIntent();
    setCheckoutIntent(null);
    if (intentFromUrl(window.location)) {
      navigate({ pathname: '/', search: stripCheckoutParams(window.location.search) }, { replace: true });
    }
  }, [navigate]);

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
    // Someone who came to buy Pro goes to the checkout first, then the intro.
    if (user && pendingOnboarding && !checkoutIntent) {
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
          checkoutIntent={checkoutIntent}
          onCheckoutIntentDone={finishCheckoutIntent}
        >
          <AppShell />
        </WinsProvider>
      );
    }
    // Keyed: a redirect can choose the tab after the screen is already up.
    return (
      <Auth key={authMode} onAuthSuccess={handleAuthSuccess} initialMode={authMode} checkoutIntent={checkoutIntent} />
    );
  };

  const playBuild = isPlayBuild();

  return (
    <>
      <UpdateBanner />
      <Routes>
        <Route path="/" element={renderHome()} />
        <Route path="/delete-account" element={<DeleteAccount />} />
        {/* The Google Play app is consumption-only, so its payment routes
            fall through to the app itself (lib/playBuild.ts). */}
        <Route path="/pay" element={playBuild ? renderHome() : <Pay />} />
        {/* The pricing page has moved to ibexoft.com. Until that page is public,
            old links go to the sign-up that leads to the checkout. Payment
            links (?_ptxn=) go to the page that opens them. */}
        <Route path="/pricing" element={playBuild ? renderHome() : <Navigate to={oldPricingTarget(location.search)} replace />} />
        <Route path="/checkout-success" element={playBuild ? renderHome() : <CheckoutSuccess />} />
        <Route path="*" element={renderHome()} />
      </Routes>
    </>
  );
}

export default App;
