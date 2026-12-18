import React from 'react';
import { Icon, Logo } from '../components/dw/icons';
import type { IconName } from '../components/dw/icons';
import { useDevice, useResolvedTheme, getStoredTheme } from '../components/dw/useDevice';
import { IBEXOFT_CONTACT_PATH, IBEXOFT_PRIVACY_PATH, ibexoftUrl } from '../lib/links';

/* Account deletion request page. Google Play requires apps that let people
   create an account to offer account deletion inside the app and at a public
   web address; the Profile screen links here and the Play Console lists this
   URL. Keep it in step with the Ibexoft Privacy Policy
   (https://ibexoft.com/privacy-policy/), which covers DailyWins.

   Styled with the app's own design system (dailywins.css), like the sign-in
   screen, so it reads as part of DailyWins whether it is opened from Profile
   or from the Play listing. */

const SUPPORT_EMAIL = 'support@ibexoft.com';
const SUBJECT = 'DailyWins account deletion request';
const MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(SUBJECT)}`;

const STEPS = [
  {
    title: 'Email us from your sign-in address',
    body: `Write to ${SUPPORT_EMAIL} from the email address you use to sign in to DailyWins.`,
  },
  {
    title: `Use the subject "${SUBJECT}"`,
    body: 'No other details are needed. We match the request to your account by its email address.',
  },
  {
    title: 'We delete everything within 30 days',
    body: 'You receive a confirmation by email once your account and data are gone.',
  },
];

const DELETED: { icon: IconName; text: string }[] = [
  { icon: 'user', text: 'Your account: name, email address and sign-in details' },
  { icon: 'check', text: 'Every win you have logged, with its text, category and date' },
  { icon: 'flag', text: 'Your categories, reminder time and time zone' },
  { icon: 'bell', text: 'Your push notification registration, so reminders stop on every device' },
];

const KEPT: { icon: IconName; text: string }[] = [
  {
    icon: 'lock',
    text: 'If you bought a subscription, Paddle, our Merchant of Record, keeps its order and tax records for the period the law requires. Cancel any active subscription before you ask for deletion.',
  },
  {
    icon: 'chart',
    text: 'Analytics data is not linked to your name or email and expires under its normal retention period.',
  },
];

const DeleteAccount: React.FC = () => {
  const device = useDevice();
  const theme = useResolvedTheme(getStoredTheme());

  return (
    <div className="dw-app" data-device={device} data-theme={theme} data-accent="sunrise" data-font="bricolage">
      <div className="dw-scroll">
        <main className="dw-canvas" style={{ maxWidth: 640 }}>
          <div className="dw-top">
            <a className="dw-iconbtn" href="/" aria-label="Back to DailyWins">
              <Icon name="chevL" size={20} />
            </a>
            <Logo size={30} fontSize={19} />
          </div>

          <h1 className="dw-display" style={{ fontSize: 26, fontWeight: 700, margin: '14px 2px 8px' }}>
            Delete your account
          </h1>
          <p style={{ fontSize: 14.5, color: 'var(--ink-2)', margin: '0 2px 22px', lineHeight: 1.55 }}>
            You can delete your DailyWins account and everything stored with it at any time. This covers accounts
            created on the website and in the DailyWins app for Android.
          </p>

          <h2 className="dw-section-label">How to request deletion</h2>
          <div className="dw-prefcard" style={{ padding: '4px 16px', marginBottom: 14 }}>
            <ol className="dw-steps">
              {STEPS.map((s, i) => (
                <li key={s.title} className="dw-step">
                  <span className="num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <div className="lbl">
                    <div className="t">{s.title}</div>
                    <div className="s">{s.body}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <a className="dw-btn block" href={MAILTO} style={{ marginBottom: 12 }}>
            <Icon name="mail" size={18} />
            Email a deletion request
          </a>
          <p style={{ fontSize: 13, color: 'var(--muted)', margin: '0 2px 26px', lineHeight: 1.5 }}>
            Only want a fresh start? Sign in and open Profile, then Delete all wins. Your wins are removed at once and
            your account stays.
          </p>

          <h2 className="dw-section-label">What is deleted</h2>
          <ul className="dw-prefcard" style={{ listStyle: 'none', marginBottom: 26 }}>
            {DELETED.map((d) => (
              <li key={d.text} className="dw-prefrow">
                <div className="ico" aria-hidden="true">
                  <Icon name={d.icon} size={18} />
                </div>
                <div className="lbl">
                  <div className="t" style={{ fontWeight: 500 }}>
                    {d.text}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <h2 className="dw-section-label">What is kept</h2>
          <ul className="dw-prefcard" style={{ listStyle: 'none', marginBottom: 10 }}>
            {KEPT.map((d) => (
              <li key={d.text} className="dw-prefrow">
                <div className="ico" aria-hidden="true">
                  <Icon name={d.icon} size={18} />
                </div>
                <div className="lbl">
                  <div className="t" style={{ fontWeight: 500 }}>
                    {d.text}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <p className="dw-credit">
            Questions?{' '}
            <a
              className="dw-inline-link"
              href={ibexoftUrl(IBEXOFT_CONTACT_PATH, 'support', 'page-footer')}
              target="_blank"
              rel="noopener"
            >
              Contact support
              <span className="dw-sr-only"> (opens in a new tab)</span>
            </a>{' '}
            ·{' '}
            <a
              className="dw-inline-link"
              href={ibexoftUrl(IBEXOFT_PRIVACY_PATH, 'legal', 'page-footer')}
              target="_blank"
              rel="noopener"
            >
              Privacy Policy
              <span className="dw-sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </main>
      </div>
    </div>
  );
};

export default DeleteAccount;
