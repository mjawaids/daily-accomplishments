# Selling Pro: Paddle setup

DailyWins Pro is sold with [Paddle Billing](https://developer.paddle.com/) on
the website only. The Google Play app shows no prices and no way to buy (see
[android/README.md](android/README.md)).

## How it works

1. **Get Pro.** A locked feature, the plan card in Profile or a Get
   Pro link leads to the checkout. Someone who isn't signed in signs in first;
   the chosen plan is kept in this browser for an hour
   (`src/lib/checkoutIntent.ts`).
2. **Checkout.** `src/lib/paddle.ts` opens the Paddle overlay with the account's
   ID in `customData.userId`. Paddle copies it onto the subscription. The app
   reads the plan from the server first, so a Pro account isn't sold a second
   subscription.
3. **Webhook.** Paddle calls `netlify/functions/paddle-webhook.ts`, which checks
   the signature and writes the plan to `profiles`.
4. **Back in the app.** `/checkout-success` checks `profiles` for about 30
   seconds and says when Pro is on. The app reads the plan at start and whenever
   it comes to the front.

`profiles` is written only by the webhook (service role) and the signup trigger,
plus by hand for [free Pro](#free-pro-without-a-subscription).
Signed-in users can read their own row and change nothing.

### Get Pro links

```
https://dailywins.ibexoft.com/get-pro?plan=yearly
https://dailywins.ibexoft.com/get-pro?plan=monthly
```

Someone already signed in goes straight to the checkout. Without `plan`, the
link means yearly. Use this path, not the home page with parameters: the Google
Play app opens links to the home page but leaves `/get-pro` to the browser, so
people who have the app can still buy
([android/README.md](android/README.md#which-links-the-app-opens)).

### The launch switch

Free limits and buy buttons appear only in a build that has
`VITE_PADDLE_CLIENT_TOKEN`, `VITE_PADDLE_PRICE_PRO_MONTHLY` and
`VITE_PADDLE_PRICE_PRO_YEARLY` (`proOnSale` in `src/lib/plan.ts`). Without all
three, every feature is open to everyone and Get Pro links lead
to a normal sign-up.
These are read when the site is built, so changing one needs a redeploy.

## Setup

Do this in the live Paddle account. To test first, do the same in a
[sandbox account](https://sandbox-vendors.paddle.com/) and set
`VITE_PADDLE_SANDBOX=true`: sandbox and live have separate products, tokens and
secrets.

### 1. Paddle

1. **Catalog > Products**: create "DailyWins Pro" with two recurring prices, $7.99
   every month and $59.99 every year. Note both price IDs (`pri_...`). The app
   shows the prices in `PRO_PRICES` (`src/lib/plan.ts`), so keep them in step.
2. **Website approval**: get `dailywins.ibexoft.com` approved.
3. **Checkout > Checkout settings**: Paddle needs a default payment link before any
   checkout works, and uses it in its emails about updating a card. It is shared
   by every product in the account. Set it to
   `https://ibexoft.com/pay`, the Ibexoft page for those links.
4. **Developer tools > Authentication**: create a client-side token (`live_...`).
5. **Developer tools > Notifications**: add a webhook destination.
   - URL: `https://dailywins.ibexoft.com/.netlify/functions/paddle-webhook`
   - Events: every `subscription.*` event. Others are ignored.
   - Copy its secret key.

### 2. Supabase

Under **Authentication > URL Configuration > Redirect URLs**, add
`https://dailywins.ibexoft.com/get-pro**`. Google sign-in and confirmation emails
then return to the checkout. Without it they return to the home page, which on a
phone with the Google Play app can open the app instead.

### 3. Netlify

Set these in the site's environment variables, then redeploy (GitHub > Actions >
Deploy > Run workflow).

| Variable | Scope | Value |
|---|---|---|
| `VITE_PADDLE_CLIENT_TOKEN` | Builds | Client-side token |
| `VITE_PADDLE_PRICE_PRO_MONTHLY` | Builds and Functions | Monthly price ID |
| `VITE_PADDLE_PRICE_PRO_YEARLY` | Builds and Functions | Yearly price ID |
| `VITE_PADDLE_PORTAL_URL` | Builds | Optional. Customer portal login link; adds a Manage button to Profile |
| `VITE_PADDLE_SANDBOX` | Builds | `true` for a sandbox account; leave unset for live |
| `PADDLE_WEBHOOK_SECRET` | Functions | **Secret.** The webhook destination's secret key |

The webhook also needs `VITE_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` at
runtime. Never give a secret a `VITE_` name: those are built into the public
site.

## What each event does

| Subscription | `subscription_status` | Plan |
|---|---|---|
| `active`, `trialing` | `active` | Pro |
| `active` with a cancellation scheduled | `active`, `cancel_at` set | Pro until `cancel_at` |
| `past_due` (Paddle is retrying the payment) | `past_due` | Pro |
| `canceled`, `paused` | `cancelled` | Free |

- Subscriptions for any other price are ignored, because the Paddle account sells
  other products too. One already recorded on an account is followed whatever its
  price, so you can put new price IDs in Netlify without losing track of earlier
  subscribers.
- Events can arrive out of order. One older than the last one applied
  (`paddle_event_at`) is ignored, and the end of an old subscription doesn't turn
  off a newer one.
- Deleting a DailyWins account doesn't cancel its subscription. Cancel it in
  Paddle.

The rules are in `netlify/lib/paddle.ts`, with tests beside it.

## Free Pro without a subscription

Accounts made before sales opened (December 23, 2026) have Pro free until
December 23, 2027. Such a `profiles` row is `active` and `pro` with no
`paddle_subscription_id`, and `current_period_ends_at` is its last day (`NULL`
means no end). The app treats it as Free from that date (`planFromProfile` in
`src/lib/plan.ts`) and offers no Manage button. If the person subscribes later,
the webhook overwrites the row as usual.

## Testing

1. With the sandbox variables set, open `/get-pro` and pay with a
   [test card](https://developer.paddle.com/concepts/payment-methods/credit-debit-card#test-payment-method).
2. `/checkout-success` should say "You have Pro" within seconds, and Profile
   should show the renewal date.
3. Cancel the subscription in Paddle. Profile should show the end date.

Paddle's **Developer tools > Simulations** can send single events to the webhook.

## Troubleshooting

- **Paid, but still on Free.** Open the destination's log in Paddle.
  - `401`: `PADDLE_WEBHOOK_SECRET` doesn't match this destination.
  - `500`: a variable is missing or the database couldn't be written. The function
    log in Netlify says which. Paddle retries by itself.
  - `200` with `processed: false`: the body gives the reason.
- **"The checkout didn't open".** The browser console has the error. Usual causes
  are an ad blocker, an unapproved domain, or a live token with
  `VITE_PADDLE_SANDBOX=true`.
