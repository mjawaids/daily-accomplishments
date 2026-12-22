import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { fetchPlan } from '../lib/plan';
import { clearIntent } from '../lib/checkoutIntent';
import { StatusPage } from '../components/dw/StatusPage';
import type { IconName } from '../components/dw/icons';
import { SUPPORT_EMAIL } from '../lib/links';

/* Where Paddle sends people after paying. The webhook turns Pro on, usually
   within seconds, so this page checks until it has. */

const CHECK_EVERY_MS = 2000;
const MAX_CHECKS = 15;

type Status = 'checking' | 'active' | 'slow' | 'signed-out';

const COPY: Record<Status, { icon?: IconName; title: string; body: string }> = {
  checking: { title: 'Turning on Pro', body: 'Paddle is confirming your payment. This usually takes a few seconds.' },
  active: { icon: 'check', title: 'You have Pro', body: 'Your full history, search, insights and your own categories are ready.' },
  slow: {
    icon: 'clock',
    title: 'Still confirming',
    body: `This is taking longer than usual. Pro turns on by itself once Paddle confirms the payment. If it has not within an hour, email ${SUPPORT_EMAIL} with your Paddle receipt.`,
  },
  'signed-out': { icon: 'user', title: 'Sign in to see your plan', body: 'Use the account you were signed in to when you paid.' },
};

const CheckoutSuccess: React.FC = () => {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    let stopped = false;
    clearIntent();
    (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (stopped) return;
      if (!session) {
        setStatus('signed-out');
        return;
      }
      for (let i = 0; i < MAX_CHECKS && !stopped; i++) {
        try {
          if ((await fetchPlan(session.user.id)).plan === 'pro') {
            if (!stopped) setStatus('active');
            return;
          }
        } catch (err) {
          console.error('Error checking plan:', err);
        }
        await new Promise((r) => setTimeout(r, CHECK_EVERY_MS));
      }
      if (!stopped) setStatus('slow');
    })();
    return () => {
      stopped = true;
    };
  }, []);

  return (
    <StatusPage {...COPY[status]}>
      {status !== 'checking' && (
        <Link className="dw-btn" style={{ textDecoration: 'none' }} to="/">
          {status === 'signed-out' ? 'Sign in' : 'Open DailyWins'}
        </Link>
      )}
    </StatusPage>
  );
};

export default CheckoutSuccess;
