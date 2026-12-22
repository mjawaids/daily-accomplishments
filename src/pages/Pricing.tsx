import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { PageHeader } from '../components/PageHeader';
import { PageFooter } from '../components/PageFooter';
import { MAX_CATEGORIES } from '../lib/categories';
import { FREE_HISTORY_DAYS, PRO_PRICES, YEARLY_PER_MONTH, YEARLY_SAVING, proOnSale } from '../lib/plan';
import { openPaymentLink } from '../lib/paddle';
import type { BillingInterval } from '../lib/plan';

/* Not rendered in the Google Play app (App.tsx, lib/playBuild.ts). List only
   features that exist, and keep this in step with the DailyWins page on
   ibexoft.com and the Pro sheet (components/dw/ProSheet.tsx). */

const FREE_FEATURES = [
  'Log unlimited wins, including ones you missed',
  `Look back over the last ${FREE_HISTORY_DAYS} days`,
  'Streak and a daily reminder',
  'Work, Personal, Learning and Health categories',
  'Totals, best day and a 7-day chart',
  'Use it offline and on every device',
];

const PRO_FEATURES = [
  'Everything in Free',
  'Your full history, back to your first win',
  'Search and filter by word, category or date',
  'Category mix, 12-week activity and your top theme',
  `Up to ${MAX_CATEGORIES} categories of your own, with colors and icons`,
];

const FAQ = [
  {
    q: 'What happens to my older wins on Free?',
    a: `They are kept. Free shows the last ${FREE_HISTORY_DAYS} days, and everything older appears as soon as you have Pro.`,
  },
  {
    q: 'Can I cancel anytime?',
    a: 'Yes. Cancel whenever you like and keep Pro until the end of the period you paid for.',
  },
  {
    q: 'Do you offer refunds?',
    a: 'Payments are non-refundable, except where the law requires a refund. The Free plan lets you try DailyWins for as long as you like before you pay.',
  },
  {
    q: 'How do I pay?',
    a: 'Paddle, the Merchant of Record, handles checkout, tax and receipts. It accepts major cards and other methods available in your country.',
  },
];

/** Handled by App.tsx: signs the visitor in if needed, then opens the checkout. */
const checkoutLink = (interval: BillingInterval) => `/?auth=signup&checkout=pro&plan=${interval}`;

function Features({ items, tick }: { items: string[]; tick: string }) {
  return (
    <ul className="space-y-4 mb-8">
      {items.map((item) => (
        <li key={item} className="flex items-start space-x-3">
          <Check className={`w-5 h-5 flex-shrink-0 mt-0.5 ${tick}`} aria-hidden="true" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

const card = 'bg-white dark:bg-slate-800 rounded-2xl shadow-lg border border-slate-200 dark:border-slate-700';

const Pricing: React.FC = () => {
  useEffect(() => {
    openPaymentLink(window.location.search).catch((err) => console.error('Error opening payment link:', err));
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 flex flex-col">
      <PageHeader title="Pricing" />

      <main className="flex-1 container mx-auto px-4 py-8">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-4xl font-bold text-slate-800 dark:text-white mb-4">Keep every win within reach</h2>
            <p className="text-xl text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
              Start free. Upgrade when you want your whole history, search and deeper insights.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            <section className={`${card} p-8 flex flex-col text-slate-700 dark:text-slate-300`} aria-labelledby="free">
              <h3 id="free" className="text-2xl font-bold text-slate-800 dark:text-white mb-2">
                Free
              </h3>
              <p className="text-4xl font-bold text-slate-800 dark:text-white mb-1">$0</p>
              <p className="text-slate-600 dark:text-slate-400 mb-6">No payment details needed</p>
              <Features items={FREE_FEATURES} tick="text-green-600 dark:text-green-400" />
              <Link
                to="/?auth=signup"
                className="mt-auto w-full py-3 px-6 text-center bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 dark:text-white rounded-xl font-semibold transition-colors"
              >
                Start free
              </Link>
            </section>

            <section className="bg-blue-700 text-white rounded-2xl shadow-xl p-8 flex flex-col" aria-labelledby="pro">
              <h3 id="pro" className="text-2xl font-bold mb-2">
                Pro
              </h3>
              <p className="text-4xl font-bold mb-1">
                {PRO_PRICES.yearly.label}
                <span className="text-lg font-normal"> a year</span>
              </p>
              <p className="mb-6">
                {YEARLY_PER_MONTH} a month, save {YEARLY_SAVING}. Or {PRO_PRICES.monthly.label} billed monthly.
              </p>
              <Features items={PRO_FEATURES} tick="text-white" />
              {proOnSale ? (
                <div className="mt-auto space-y-3">
                  <Link
                    to={checkoutLink('yearly')}
                    className="block w-full py-3 px-6 text-center bg-white text-blue-700 rounded-xl font-semibold hover:bg-blue-50 transition-colors"
                  >
                    Get Pro yearly
                  </Link>
                  <Link
                    to={checkoutLink('monthly')}
                    className="block w-full py-3 px-6 text-center border border-white text-white rounded-xl font-semibold hover:bg-blue-800 transition-colors"
                  >
                    Get Pro monthly
                  </Link>
                </div>
              ) : (
                <p className="mt-auto font-semibold">Available soon</p>
              )}
            </section>
          </div>

          <p className="mt-6 text-sm text-center text-slate-600 dark:text-slate-400">
            Prices are in US dollars. Tax may be added at checkout. Subscriptions renew automatically until cancelled.
          </p>

          <section className="mt-12" aria-labelledby="faq">
            <h3 id="faq" className="text-2xl font-bold text-slate-800 dark:text-white text-center mb-8">
              Questions
            </h3>
            <div className="grid md:grid-cols-2 gap-6">
              {FAQ.map(({ q, a }) => (
                <div key={q} className={`${card} p-6`}>
                  <h4 className="font-semibold text-slate-800 dark:text-white mb-2">{q}</h4>
                  <p className="text-slate-600 dark:text-slate-400 text-sm">{a}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      <PageFooter />
    </div>
  );
};

export default Pricing;
