/* DailyWins — the Pro sheet: what Pro adds, both prices and the way to the
   checkout. Opened by every locked feature and by Get Pro links.

   In the Google Play app it only describes Pro: no prices, no buy button and no
   link, as Google Play requires (lib/playBuild.ts). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDW } from './useDW';
import { Sheet } from './components';
import { Icon } from './icons';
import type { IconName } from './icons';
import { getStoredTheme, useResolvedTheme } from './useDevice';
import { trackEvent } from '../../lib/analytics';
import { IBEXOFT_REFUND_PATH, legalUrl } from '../../lib/links';
import { MAX_CATEGORIES } from '../../lib/categories';
import { openProCheckout } from '../../lib/paddle';
import { FREE_HISTORY_DAYS, PRO_PRICES, YEARLY_PER_MONTH, YEARLY_SAVING } from '../../lib/plan';
import type { BillingInterval, ProFeature } from '../../lib/plan';
import { isPlayBuild } from '../../lib/playBuild';

const TITLE_ID = 'dw-pro-title';

/** The headline says what the feature that was tapped gives you. */
const TITLES: Record<ProFeature, string> = {
  history: 'See everything you have achieved',
  search: 'Find any win in seconds',
  insights: 'See the patterns in your wins',
  categories: 'Track what matters to you',
};

const BENEFITS: Array<{ icon: IconName; title: string; body: string }> = [
  { icon: 'clock', title: 'Your full history', body: `Every win you have logged, not only the last ${FREE_HISTORY_DAYS} days` },
  { icon: 'search', title: 'Search and filters', body: 'Find any win by word, category or date' },
  { icon: 'insights', title: 'Full insights', body: 'Category mix, 12-week activity and your top theme' },
  { icon: 'plus', title: 'Your own categories', body: `Up to ${MAX_CATEGORIES}, each with its own color and icon` },
];

const PLANS: Array<{ interval: BillingInterval; name: string; note: string }> = [
  { interval: 'yearly', name: 'Yearly', note: `${YEARLY_PER_MONTH} a month, save ${YEARLY_SAVING}` },
  { interval: 'monthly', name: 'Monthly', note: 'Billed every month' },
];

export function ProSheet() {
  const { proSheet, closePro, refreshPlan, showToast, userId, prefs } = useDW();
  const theme = useResolvedTheme(getStoredTheme());
  const inPlayApp = isPlayBuild();
  const startNow = proSheet?.checkout ?? null;
  const [interval, setChosen] = useState<BillingInterval>(startNow ?? 'yearly');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const checkout = useCallback(
    async (chosen: BillingInterval) => {
      setBusy(true);
      setFailed(false);
      trackEvent('begin_checkout', 'Pro', chosen);
      try {
        // Bought on another device a moment ago? Never sell a second subscription.
        if ((await refreshPlan()).plan === 'pro') {
          showToast('You already have Pro', 'star');
          closePro();
          return;
        }
        await openProCheckout(chosen, { id: userId, email: prefs.email }, theme);
      } catch (err) {
        console.error('Error opening checkout:', err);
        setFailed(true);
      } finally {
        setBusy(false);
      }
    },
    [userId, prefs.email, theme, refreshPlan, showToast, closePro]
  );

  // A Get Pro link already chose a plan: go straight to the checkout, once.
  // The sheet stays behind it for anyone who closes the checkout.
  const started = useRef(false);
  useEffect(() => {
    if (!startNow || inPlayApp || started.current) return;
    started.current = true;
    void checkout(startNow);
  }, [startNow, inPlayApp, checkout]);

  if (!proSheet) return null;

  return (
    <Sheet labelledBy={TITLE_ID} onClose={closePro} style={{ maxHeight: '94%', overflowY: 'auto' }}>
      <h3 id={TITLE_ID} style={{ marginBottom: 4 }}>
        {TITLES[proSheet.feature]}
      </h3>
      <p className="dw-danger-note">
        {inPlayApp
          ? 'This is a Pro feature. Pro members can use it here by signing in.'
          : 'DailyWins Pro keeps every win within reach.'}
      </p>
      <ul className="dw-benefits">
        {BENEFITS.map((b) => (
          <li key={b.title}>
            <span className="ico" aria-hidden="true">
              <Icon name={b.icon} size={18} />
            </span>
            <span className="lbl">
              <span className="t">{b.title}</span>
              <span className="s">{b.body}</span>
            </span>
          </li>
        ))}
      </ul>

      {inPlayApp ? (
        <button className="dw-btn ghost block" onClick={closePro}>
          Got it
        </button>
      ) : (
        <>
          <div className="dw-plans" role="group" aria-label="Billing period">
            {PLANS.map((p) => (
              <button
                key={p.interval}
                type="button"
                className={'dw-plan' + (interval === p.interval ? ' active' : '')}
                aria-pressed={interval === p.interval}
                onClick={() => setChosen(p.interval)}
              >
                <span className="n">{p.name}</span>
                <span className="p">{PRO_PRICES[p.interval].label}</span>
                <span className="s">{p.note}</span>
              </button>
            ))}
          </div>
          <div role="alert">
            {failed && (
              <p className="dw-field-error" style={{ margin: '0 2px 10px' }}>
                The checkout didn't open. Check your connection and any ad blocker, then try again.
              </p>
            )}
          </div>
          <button className="dw-btn block" disabled={busy} onClick={() => checkout(interval)}>
            {busy ? 'Opening checkout…' : 'Continue to checkout'}
          </button>
          <p className="dw-steps-note">
            Renews automatically. Cancel anytime and keep Pro until the period ends. Tax may be added at checkout.
            Payments are non-refundable, except where the law requires a refund.{' '}
            <a className="dw-inline-link" href={legalUrl(IBEXOFT_REFUND_PATH, 'pro-sheet')} target="_blank" rel="noopener">
              Refund Policy
              <span className="dw-sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </>
      )}
    </Sheet>
  );
}

interface ProNudgeProps {
  feature: ProFeature;
  title: string;
  body: string;
}

/** Stands in for a locked feature, and opens the Pro sheet. */
export function ProNudge({ feature, title, body }: ProNudgeProps) {
  const { openPro } = useDW();
  return (
    <div className="dw-nudge dw-nudge--pro">
      <div className="ico">
        <Icon name="lock" size={19} />
      </div>
      <div className="txt">
        <div className="t">{title}</div>
        <div className="s">{body}</div>
      </div>
      <button className="dw-btn sm" onClick={() => openPro(feature)}>
        See what's in Pro
      </button>
    </div>
  );
}
