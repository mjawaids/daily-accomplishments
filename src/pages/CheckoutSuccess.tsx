import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fetchPlan } from '../lib/plan';
import { clearIntent } from '../lib/checkoutIntent';
import { PageHeader } from '../components/PageHeader';

/* Where Paddle sends people after paying. The webhook turns Pro on, usually
   within seconds, so this page checks until it has. */

const CHECK_EVERY_MS = 2000;
const MAX_CHECKS = 15;

type Status = 'checking' | 'active' | 'slow' | 'signed-out';

const COPY: Record<Status, { title: string; body: string }> = {
  checking: { title: 'Turning on Pro', body: 'Paddle is confirming your payment. This usually takes a few seconds.' },
  active: { title: 'You have Pro', body: 'Your full history, search, insights and your own categories are ready.' },
  slow: {
    title: 'Still confirming',
    body: 'This is taking longer than usual. Pro turns on by itself once Paddle confirms the payment. If it has not within an hour, email support@ibexoft.com with your Paddle receipt.',
  },
  'signed-out': { title: 'Sign in to see your plan', body: 'Use the account you were signed in to when you paid.' },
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

  const { title, body } = COPY[status];
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      <PageHeader title="Your plan" />
      <main className="container mx-auto px-4 py-8 max-w-xl">
        <div className="bg-white dark:bg-slate-800 rounded-xl p-8 shadow-lg text-center" role="status">
          {status === 'checking' && (
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin motion-reduce:animate-none mx-auto mb-4" />
          )}
          {status === 'active' && <CheckCircle2 className="w-16 h-16 text-green-600 mx-auto mb-4" aria-hidden="true" />}
          <h2 className="text-2xl font-bold text-slate-800 dark:text-white mb-2">{title}</h2>
          <p className="text-slate-600 dark:text-slate-300 mb-6">{body}</p>
          {status !== 'checking' && (
            <Link
              to="/"
              className="inline-block px-6 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors"
            >
              {status === 'signed-out' ? 'Sign in' : 'Open DailyWins'}
            </Link>
          )}
        </div>
      </main>
    </div>
  );
};

export default CheckoutSuccess;
