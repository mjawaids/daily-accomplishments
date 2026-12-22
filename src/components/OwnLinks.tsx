/* Links to our own sites that change inside the Google Play app, where nothing
   may lead to a page with a checkout (lib/playBuild.ts). */
import type { ReactNode } from 'react';
import { IBEXOFT_CONTACT_PATH, SUPPORT_EMAIL, ibexoftUrl } from '../lib/links';
import type { LinkPlacement } from '../lib/links';
import { isPlayBuild } from '../lib/playBuild';

interface SupportLinkProps {
  placement: LinkPlacement;
  className?: string;
  children: ReactNode;
}

/** The contact page, or an email to support inside the Play app. */
export function SupportLink({ placement, className, children }: SupportLinkProps) {
  if (isPlayBuild()) {
    return (
      <a className={className} href={`mailto:${SUPPORT_EMAIL}`}>
        {children}
      </a>
    );
  }
  return (
    <a className={className} href={ibexoftUrl(IBEXOFT_CONTACT_PATH, 'support', placement)} target="_blank" rel="noopener">
      {children}
      <span className="sr-only dw-sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** A "Developed by" / "Powered by" credit: plain text inside the Play app. */
export function CreditLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  if (isPlayBuild()) return <span>{children}</span>;
  return (
    <a className={className} href={href} target="_blank" rel="noopener">
      {children}
    </a>
  );
}
