/* Paddle Billing (Paddle.js v2): loads the script on demand and opens the Pro
   checkout. Never call this inside the Google Play app (lib/playBuild.ts). */

import { PRO_PRICE_IDS } from './plan';
import type { BillingInterval } from './plan';

const PADDLE_SRC = 'https://cdn.paddle.com/paddle/v2/paddle.js';

interface PaddleGlobal {
  Environment: { set: (env: 'sandbox') => void };
  Initialize: (opts: { token: string }) => void;
  Checkout: { open: (opts: Record<string, unknown>) => void };
}
type PaddleWindow = Window & { Paddle?: PaddleGlobal };

let ready: Promise<PaddleGlobal> | null = null;

function loadPaddle(): Promise<PaddleGlobal> {
  ready ??= new Promise<PaddleGlobal>((resolve, reject) => {
    const token = import.meta.env.VITE_PADDLE_CLIENT_TOKEN;
    if (!token) {
      reject(new Error('VITE_PADDLE_CLIENT_TOKEN is not set'));
      return;
    }
    const script = document.createElement('script');
    script.src = PADDLE_SRC;
    script.async = true;
    script.onload = () => {
      const paddle = (window as unknown as PaddleWindow).Paddle;
      if (!paddle) {
        reject(new Error('Paddle.js loaded without window.Paddle'));
        return;
      }
      // The environment has to be set before Initialize.
      if (import.meta.env.VITE_PADDLE_SANDBOX === 'true') paddle.Environment.set('sandbox');
      paddle.Initialize({ token });
      resolve(paddle);
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('Failed to load Paddle.js'));
    };
    document.head.appendChild(script);
  }).catch((err) => {
    ready = null; // let the next press try again
    throw err;
  });
  return ready;
}

/** For /pay, where Paddle's emails link with `?_ptxn=<transaction>`. Paddle.js
    opens that checkout by itself once loaded. False when there is no
    transaction to pay. */
export async function openPaymentLink(search: string): Promise<boolean> {
  if (!new URLSearchParams(search).get('_ptxn')) return false;
  await loadPaddle();
  return true;
}

/** Opens the Pro checkout over the page. Paddle copies customData onto the
    subscription, which is how the webhook knows whose account to upgrade. */
export async function openProCheckout(
  interval: BillingInterval,
  user: { id: string; email?: string },
  theme: 'light' | 'dark' = 'light'
): Promise<void> {
  const priceId = PRO_PRICE_IDS[interval];
  if (!priceId) throw new Error(`No Paddle price ID for the ${interval} plan`);
  const paddle = await loadPaddle();
  paddle.Checkout.open({
    items: [{ priceId, quantity: 1 }],
    ...(user.email ? { customer: { email: user.email } } : {}),
    customData: { userId: user.id },
    settings: {
      displayMode: 'overlay',
      theme,
      successUrl: `${window.location.origin}/checkout-success`,
    },
  });
}
