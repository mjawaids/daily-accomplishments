import React, { useEffect, useState } from 'react';
import { StatusPage } from '../components/dw/StatusPage';
import { SUPPORT_EMAIL } from '../lib/links';
import { openPaymentLink } from '../lib/paddle';

/* Paddle's default payment link. Paddle sends people here from its emails, for
   example to update a card, with `?_ptxn=<transaction>`, and Paddle.js opens
   that checkout. Every Ibexoft product in the Paddle account shares this page,
   so it doesn't name one. Not in the Google Play app (App.tsx). */

type Status = 'opening' | 'open' | 'failed' | 'no-link';

const Pay: React.FC = () => {
  const [status, setStatus] = useState<Status>('opening');

  useEffect(() => {
    let left = false;
    openPaymentLink(window.location.search)
      .then((found) => !left && setStatus(found ? 'open' : 'no-link'))
      .catch((err) => {
        console.error('Error opening payment link:', err);
        if (!left) setStatus('failed');
      });
    return () => {
      left = true;
    };
  }, []);

  if (status === 'opening') {
    return <StatusPage logo={false} title="Opening your payment" body="Paddle's secure checkout opens on this page." />;
  }
  if (status === 'no-link') {
    return (
      <StatusPage
        logo={false}
        icon="mail"
        title="Nothing to pay here"
        body="Open this page from the link in your Paddle email. It carries the details of your payment."
      />
    );
  }
  const reload = (
    <button className="dw-btn" onClick={() => window.location.reload()}>
      {status === 'failed' ? 'Try again' : 'Open it again'}
    </button>
  );
  return status === 'failed' ? (
    <StatusPage
      logo={false}
      icon="alert"
      title="The checkout didn't open"
      body={`Check your connection and any ad blocker, then try again. If it still doesn't open, email ${SUPPORT_EMAIL}.`}
    >
      {reload}
    </StatusPage>
  ) : (
    <StatusPage logo={false} icon="lock" title="Your payment" body="The checkout is open on this page. If you closed it, you can open it again.">
      {reload}
    </StatusPage>
  );
};

export default Pay;
