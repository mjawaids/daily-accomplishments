/* DailyWins — a full page with one message: loading, done or something to do.
   Used by the pages Paddle sends people to. */
import type { ReactNode } from 'react';
import { Icon, Logo } from './icons';
import type { IconName } from './icons';
import { getStoredTheme, useDevice, useResolvedTheme } from './useDevice';

interface StatusPageProps {
  /** Off on pages shared with other Ibexoft products. */
  logo?: boolean;
  /** Left out, a spinner shows. */
  icon?: IconName;
  title: string;
  body: string;
  /** The next step, such as a `dw-btn`. */
  children?: ReactNode;
}

export function StatusPage({ logo = true, icon, title, body, children }: StatusPageProps) {
  const device = useDevice();
  const theme = useResolvedTheme(getStoredTheme());
  return (
    <div className="dw-app" data-device={device} data-theme={theme} data-accent="sunrise" data-font="bricolage">
      <main className="dw-status-page">
        {logo && <Logo size={34} fontSize={21} />}
        <div className="dw-status-body" role="status">
          {icon ? (
            <span className="ico" aria-hidden="true">
              <Icon name={icon} size={28} />
            </span>
          ) : (
            <span className="dw-spinner" aria-hidden="true" />
          )}
          <h1>{title}</h1>
          <p>{body}</p>
        </div>
        {children}
      </main>
    </div>
  );
}
