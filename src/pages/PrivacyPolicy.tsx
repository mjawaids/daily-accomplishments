import React from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { PageFooter } from '../components/PageFooter';

const PrivacyPolicy: React.FC = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 flex flex-col">
      <PageHeader title="Privacy Policy" />
      
      <main className="flex-1">
        <div className="container mx-auto px-4 py-8 max-w-4xl">
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-xl p-8">
            <div className="text-lg leading-relaxed text-slate-700 dark:text-slate-300">
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
                <strong>Effective Date:</strong> December 18, 2026
              </p>
              
              <p className="mb-6">
                DailyWins ("we", "our", "us") is owned and operated by <strong>Muhammad Jawaid Shamshad</strong>. 
                Your privacy matters, and this policy explains how we collect, use, and safeguard your personal information.
              </p>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">Information We Collect</h2>
              <ul className="list-disc pl-6 space-y-2 mb-6">
                <li>Account details (name, email, password) when you sign up. If you continue with Google, we receive your name, email address and profile photo from Google.</li>
                <li>Content you create: your wins, their categories and dates, and your custom categories.</li>
                <li>Settings: reminder time, time zone and theme.</li>
                <li>Push notification registration (a device identifier from OneSignal) if you turn on reminders.</li>
                <li>Usage data through Google Analytics: pages viewed, features used, device and browser type, and approximate location derived from your IP address.</li>
                <li>Payment details (handled securely by Paddle, our Merchant of Record). We do not see or store card numbers.</li>
              </ul>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">How We Use Information</h2>
              <ul className="list-disc pl-6 space-y-2 mb-6">
                <li>To provide and improve DailyWins.</li>
                <li>To communicate with you about your account, support, or service updates.</li>
                <li>To comply with legal obligations.</li>
              </ul>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">Sharing Your Information</h2>
              <ul className="list-disc pl-6 space-y-2 mb-6">
                <li>We do not sell your data.</li>
                <li>Paddle processes all payments, and shares limited order information with us for account management.</li>
                <li>We use these service providers to run DailyWins: Supabase (database and sign-in), Netlify (hosting), OneSignal (push reminders), Google Analytics (usage analytics) and Paddle (payments). They process data only to provide their service.</li>
              </ul>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">Security</h2>
              <p className="mb-6">
                All data is encrypted in transit (HTTPS). Your wins are private to your account and protected by
                database access rules, so no other user can read them.
              </p>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">Data Retention</h2>
              <p className="mb-6">
                We retain information as long as needed to deliver services, comply with laws, or resolve disputes.
              </p>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">Your Rights</h2>
              <p className="mb-6">
                You may have rights to access, correct, or delete your personal data depending on your jurisdiction. 
                Contact us at <a href="mailto:support@ibexoft.com" className="text-blue-600 dark:text-blue-400 underline underline-offset-2">support@ibexoft.com</a>.
              </p>

              <h2 className="text-2xl font-bold text-slate-800 dark:text-white mt-8 mb-4">Deleting Your Account</h2>
              <p className="mb-6">
                You can delete your account and all of its data at any time. See{' '}
                <Link to="/delete-account" className="text-blue-600 dark:text-blue-400 underline underline-offset-2">Delete your account</Link>{' '}
                for how it works and what is removed. You can also delete all of your wins at once from Profile in the app.
              </p>
            </div>
          </div>
        </div>
      </main>

      <PageFooter />
    </div>
  );
};

export default PrivacyPolicy;