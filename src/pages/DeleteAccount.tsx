import React from 'react';
import { PageHeader } from '../components/PageHeader';
import { PageFooter } from '../components/PageFooter';

/* Account deletion request page. Google Play requires apps that let people
   create an account to offer account deletion inside the app and at a public
   web address; the Profile screen links here and the Play Console lists this
   URL. Keep it in step with the Ibexoft Privacy Policy
   (https://ibexoft.com/privacy-policy/), which covers DailyWins. */

const SUPPORT_EMAIL = 'support@ibexoft.com';
const MAILTO = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('DailyWins account deletion request')}`;

const DeleteAccount: React.FC = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 flex flex-col">
      <PageHeader title="Delete Your Account" />

      <main className="flex-1">
        <div className="container mx-auto px-4 py-8 max-w-4xl">
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl p-8">
            <div className="text-lg leading-relaxed text-slate-700 dark:text-slate-300">
              <p className="mb-6">
                You can delete your DailyWins account and all of the data stored with it at any time. This applies
                to accounts created on the website and in the DailyWins app for Android.
              </p>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">How to request deletion</h2>
              <ol className="list-decimal pl-6 space-y-2 mb-6">
                <li>
                  Send an email to{' '}
                  <a href={MAILTO} className="text-blue-600 dark:text-blue-400 underline underline-offset-2">
                    {SUPPORT_EMAIL}
                  </a>{' '}
                  from the email address you use to sign in to DailyWins.
                </li>
                <li>Use the subject line "DailyWins account deletion request".</li>
                <li>Your account and data are deleted within 30 days, and you receive a confirmation by email.</li>
              </ol>
              <p className="mb-6">
                To remove only your wins and keep your account, sign in and choose Profile, then Delete all wins.
                This takes effect immediately.
              </p>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">What is deleted</h2>
              <ul className="list-disc pl-6 space-y-2 mb-6">
                <li>Your account: name, email address and sign-in details.</li>
                <li>Every win you have logged, with its text, category and date.</li>
                <li>Your categories, reminder settings, time zone and theme.</li>
                <li>Your push notification registration, so reminders stop on every device.</li>
              </ul>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">What is kept</h2>
              <ul className="list-disc pl-6 space-y-2 mb-6">
                <li>
                  If you bought a subscription, Paddle, our Merchant of Record, keeps its order and tax records for
                  the period the law requires. Cancel any active subscription before requesting deletion.
                </li>
                <li>Analytics data is not linked to your name or email and expires under Google Analytics retention settings.</li>
              </ul>
            </div>
          </div>
        </div>
      </main>

      <PageFooter />
    </div>
  );
};

export default DeleteAccount;
