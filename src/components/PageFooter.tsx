import { Link } from 'react-router-dom';
import { Calendar, ExternalLink } from 'lucide-react';
import {
  IBEXOFT_CONTACT_PATH,
  IBEXOFT_PRIVACY_PATH,
  IBEXOFT_REFUND_PATH,
  IBEXOFT_TERMS_PATH,
  ibexoftUrl,
  jawaidUrl,
} from '../lib/links';
import { isPlayBuild } from '../lib/playBuild';

export function PageFooter() {
  // The Play app is consumption-only: no route to the checkout (lib/playBuild.ts).
  const showPricing = !isPlayBuild();
  return (
    <footer className="bg-slate-800 dark:bg-slate-900 text-white mt-12">
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col items-center space-y-6">
          <div className="flex items-center space-x-3">
            <Calendar className="w-6 h-6 text-blue-400" />
            <span className="text-xl font-bold">Daily Wins</span>
          </div>
          
          <p className="text-slate-300 text-center max-w-md text-sm">
            Track your daily accomplishments and build momentum towards your goals.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-4 text-sm">
            <a
              href={ibexoftUrl(IBEXOFT_PRIVACY_PATH, 'legal', 'page-footer')}
              target="_blank"
              rel="noopener"
              className="text-blue-400 hover:text-blue-300 transition-colors"
            >
              Privacy Policy
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <span className="text-slate-500">•</span>
            <a
              href={ibexoftUrl(IBEXOFT_REFUND_PATH, 'legal', 'page-footer')}
              target="_blank"
              rel="noopener"
              className="text-blue-400 hover:text-blue-300 transition-colors"
            >
              Refund Policy
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <span className="text-slate-500">•</span>
            <a
              href={ibexoftUrl(IBEXOFT_TERMS_PATH, 'legal', 'page-footer')}
              target="_blank"
              rel="noopener"
              className="text-blue-400 hover:text-blue-300 transition-colors"
            >
              Terms & Conditions
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            <span className="text-slate-500">•</span>
            {showPricing && (
              <>
                <Link to="/pricing" className="text-blue-400 hover:text-blue-300 transition-colors">Pricing</Link>
                <span className="text-slate-500">•</span>
              </>
            )}
            <a
              href={ibexoftUrl(IBEXOFT_CONTACT_PATH, 'support', 'page-footer')}
              target="_blank"
              rel="noopener"
              className="text-blue-400 hover:text-blue-300 transition-colors"
            >
              Contact
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>

          <div className="flex flex-col sm:flex-row items-center space-y-4 sm:space-y-0 sm:space-x-8">
            <div className="text-slate-300 text-sm">
              Developed with ❤️ by{' '}
              <a
                href={jawaidUrl('page-footer')}
                target="_blank"
                rel="noopener"
                className="text-blue-400 hover:text-blue-300 font-medium transition-colors"
              >
                Jawaid
              </a>
            </div>
            
            <a
              href={ibexoftUrl('/', 'credit', 'page-footer')}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center space-x-2 px-3 py-1.5 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-full text-xs font-medium hover:from-purple-700 hover:to-blue-700 transition-all shadow-lg hover:shadow-xl transform hover:scale-105"
            >
              <span>Powered by Ibexoft</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="text-slate-400 text-xs text-center">
            © 2025 Daily Wins. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  );
}