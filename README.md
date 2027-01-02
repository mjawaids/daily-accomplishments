# DailyWins — Record What You Actually Got Done 🌅

A calm, celebratory Progressive Web App for logging your daily wins — part achievement tracker, part journal, part solo stand-up. Built offline-first with real-time sync, a warm hand-crafted design system, and full PWA installability.

## ✨ Features

### 🎯 Core
- **Log your wins** — Capture what you got done in your own words, in categories you control. Every account starts with Work, Personal, Learning and Health, and you can add, rename, recolor, re-icon or delete them (up to 20) from Profile. Adding categories is a Pro feature.
- **Timeline** — A day-grouped feed of your wins on a colored timeline rail, with a sticky "Today / Yesterday / weekday" date header and "Load older" paging.
- **Search & filter** — Search your wins by text or category name (accent-insensitive), filter by one or more categories, and jump to a specific date. Press `/` on the Timeline to open it. A Pro feature.
- **Quick composer** — An inline composer on the timeline (`Ctrl/⌘ + Enter` to save); a full sheet (with category picker and **back-dating**) for editing or logging a missed win.
- **Streaks & nudges** — A streak counter and a contextual nudge banner that encourages you to keep your run alive.
- **Insights** — Stat cards (streak, this week, total, best day), a last-7-days bar chart, a category-mix breakdown, and a 12-week activity heatmap — computed over your full history. The category mix, heatmap and top theme are Pro features.
- **Onboarding intro** — A 3-step intro carousel shown once to new accounts, whether they sign up with email or Google. Replay it any time from **Profile → Help → Replay intro**, from the "New here? Take the 30-second tour" link on the empty timeline, or by opening the app with `?tour=1` (the param is removed once the tour opens). Navigate with Next/Back, the step dots, ←/→ keys or a swipe; Esc closes it.
- **Profile** — See your plan, edit your display name (the email shown is your sign-in address), switch theme, manage push reminders and their time, manage categories, replay the intro, and review per-category counts. The footer shows the running version. A weekly digest is listed as "Coming soon" and is not implemented yet. "Delete all wins" asks for confirmation first.

### 🎨 Design & UX
- **Warm, custom design system** — Hand-built design tokens (`src/styles/dailywins.css`) scoped under `.dw-app`, themed via data attributes. Brand mark is a rising sun + checkmark in a sunrise gradient.
- **Light / Dark / Auto** — Theme preference with an `Auto` mode that follows your device. Auto is the default until you pick Light or Dark.
- **Accessible** — Built to WCAG 2.2 AA: labelled controls, a visible focus ring, 44px touch targets, sheets that trap focus and close on Esc, announced toasts, and contrast checked in both themes and every accent.
- **Responsive shell** — A sidebar layout on desktop and a bottom tab bar + composer on mobile, driven from a single responsive component.
- **Typography** — Bricolage Grotesque (display) + Hanken Grotesk (body).
- **Delight** — Confetti on a new win, toasts, and subtle entrance animations (respecting `prefers-reduced-motion`).
- **Design system of record** — The tokens and brand rules also live in a Claude Design system ([DailyWins](https://claude.ai/artifact/XJuytAvtF6nVVD9YRsNENg), private to the owner). New screens are mocked up there before they're built. UI work follows the `ui-ux` project skill (`.claude/skills/ui-ux/SKILL.md`) and is checked with `npm run ui:check`.

### 📱 Progressive Web App
- **Installable** — Full web manifest + multi-resolution favicons/icons; installs as a native-like app on mobile and desktop. An **Install app** button appears on the sign-in screen, in the desktop sidebar, in the mobile Timeline header and in Profile whenever this device can install: in Chrome, Edge and Samsung Internet it opens the browser's install dialog; on iPhone/iPad and in Safari 17+ on macOS (which have no install API) it shows the Add to Home Screen / Add to Dock steps. It hides once the app is installed, and in browsers with no install path (Firefox).
- **Google Play app** — The Android app on Google Play (`com.ibexoft.dailywins`) is a Trusted Web Activity that opens this site full screen, built by Bubblewrap in `.github/workflows/android.yml` from `android/twa-manifest.json`. It is consumption-only: inside it the `/checkout-success` page and Get Pro links are hidden or ignored, locked features open a sheet that describes Pro without a price or link, and links to our own sites become an email address, plain text or a version of the page without its site menu (`src/lib/playBuild.ts`), as Google Play's Payments policy requires without Play Billing. See [android/README.md](android/README.md).
- **Browser extension** — A toolbar popup for Chrome and Edge that logs a win from any page: pick a category, today or yesterday, and save. It shows the streak and today's wins, turns text selected on a page into a win from the right-click menu, and keeps wins on the device until the server has them. Same accounts and database as the app. See [extension/README.md](extension/README.md).
- **Offline-first** — Works fully offline using IndexedDB; changes apply optimistically. A small status pill says when you're offline and how many changes are waiting to sync, with a Sync now button once you're back.
- **Background sync** — Pending offline changes sync automatically when you reconnect.
- **Update prompt** — When a new version is deployed, a banner offers a Reload button (see [Updates and caching](#7-updates-and-caching)).
- **Push reminders** — Optional daily "log a win" notification at a time you choose, in your own timezone, delivered via OneSignal (see [Push reminders](#5-push-reminders-optional)).

### 🔐 Authentication & Data
- **Email/password + Google** — Supabase Auth with email/password and **Continue with Google** (OAuth). Same-email accounts are linked automatically by Supabase.
- **Legal pages** — DailyWins has no legal pages of its own. The sign-in screen, the Pro sheet and the account deletion page link to the Ibexoft [Privacy Policy](https://ibexoft.com/privacy-policy/), [Terms & Conditions](https://ibexoft.com/terms-and-conditions/) and [Refund Policy](https://ibexoft.com/refund-policy/), which cover every Ibexoft product, opening in a new tab. The old `/privacy`, `/terms` and `/refund` paths 301-redirect there (`netlify.toml`).
- **Support link** — (In the Google Play app these are an email link and plain text.) The sign-in/sign-up screen, the Profile screen's Help section (**Contact support**) and the account deletion page link to the [Ibexoft contact page](https://ibexoft.com/contact/), opening in a new tab. Every link to our own sites — ibexoft.com (support and the "Powered by Ibexoft" credit) and jawaid.dev (the "Developed by Jawaid" credit) — is built by `src/lib/links.ts` with `utm_source=dailywins`, `utm_medium=referral`, `utm_campaign=support|legal|credit` and `utm_content` set to where the link sits (`auth-signin`, `auth-signup`, `profile`, `timeline`, `page-footer`), and keeps the referrer (`rel="noopener"`, no `noreferrer`) so those sites' analytics can attribute the visit.
- **Google profile** — Uses your Google display name and avatar when signed in with Google.
- **Account deletion** — Profile → Account & data → **Delete account** opens `/delete-account`, a public page styled with the app's design system that explains how to request deletion of the account and all its data (email from the sign-in address; completed within 30 days) and what Paddle keeps. Google Play requires this page for apps with sign-up. "Delete all wins" in Profile removes wins immediately.
- **Row Level Security** — Every win is private to its owner, enforced at the database level.
- **Real-time-ready** — Data is keyed to your user and synced through Supabase.

### 📈 Analytics & Billing
- **Google Analytics** (optional) — Page views, auth events, win add/edit/delete, connectivity, the PWA install funnel, and intro tour opens/completions/closes.
- **Free and Pro** (optional) — Free has unlimited logging, streaks, reminders, the four starting categories, basic insights and the last 30 days of wins; older wins are kept and counted, not shown. Pro ($7.99 a month or $59.99 a year) adds the full history, search and filters, full insights and adding categories. Sold on the website through Paddle: a Pro sheet opened by locked features, Get Pro links, and a Netlify webhook function that keeps `profiles` up to date. Limits apply only when the Paddle variables are set; without them every feature is open. The limits are applied in the app (`src/lib/plan.ts`), while the plan itself can only be written by the server. Prices for visitors are on the [DailyWins page on ibexoft.com](https://ibexoft.com/products/dailywins/#pricing), where the old `/pricing` address leads. See [WEBHOOK_SETUP.md](WEBHOOK_SETUP.md).

## 🏗️ Tech Stack

- **React 18** + **TypeScript** + **Vite**
- **Custom CSS design system** (`dailywins.css`) for all screens; **Tailwind CSS** only for its base reset and the loading screen
- **Supabase** — Auth (email/password + Google OAuth) and PostgreSQL with Row Level Security
- **IndexedDB** + **Service Worker** — offline storage, caching, and background sync
- **react-router-dom** — checkout and account deletion routes
- **Paddle** + **Netlify Functions** — subscriptions (optional); a scheduled Netlify Function also sends push reminders
- **OneSignal** — web push (optional)
- **vite-plugin-pwa** (Workbox) — service worker generation
- **Vitest** — unit tests
- **Google Analytics 4** — product analytics (optional)

## 🚀 Quick Start

### Prerequisites
- Node.js 22 and npm (pinned in `.nvmrc`)
- A free [Supabase](https://supabase.com) project

### 1. Install
```bash
git clone https://github.com/mjawaids/daily-accomplishments.git
cd daily-accomplishments
npm install
```

### 2. Configure environment
Copy the example env and fill in your values:
```bash
cp .env.example .env
```

| Variable | Required | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | ✅ | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | ✅ | Supabase anon/public key |
| `VITE_GA_TRACKING_ID` | optional | Google Analytics 4 measurement ID |
| `VITE_PADDLE_CLIENT_TOKEN` | optional | Paddle client-side token. With both price IDs, puts Pro on sale and turns on Free limits |
| `VITE_PADDLE_PRICE_PRO_MONTHLY` | optional | Paddle price ID, Pro monthly (site and webhook) |
| `VITE_PADDLE_PRICE_PRO_YEARLY` | optional | Paddle price ID, Pro yearly (site and webhook) |
| `VITE_PADDLE_PORTAL_URL` | optional | Paddle customer portal link for the Manage button in Profile |
| `VITE_PADDLE_SANDBOX` | optional | `true` to use Paddle sandbox |
| `VITE_ONESIGNAL_APP_ID` | optional | OneSignal App ID — public by design (push reminders) |
| `PADDLE_WEBHOOK_SECRET` | optional | Server-side Paddle webhook secret (Netlify) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ for functions | Server-side key for Netlify functions |
| `ONESIGNAL_REST_API_KEY` | optional | **Secret.** Server-side OneSignal key (Netlify) |

Node 22 is pinned in `.nvmrc` — `@supabase/supabase-js` declares `engines: node >=22`.

> Server-side secrets (no `VITE_` prefix) must be set in your host's dashboard, never in client code.

### 3. Database
Apply the SQL in `supabase/migrations/` to your project (via the Supabase SQL editor or CLI). This creates the `accomplishments`, `categories`, `profiles`, `user_settings`, `notification_log`, `brevo_sync` and `brevo_signups` tables, plus the RLS policies, triggers and RPC functions around them. Then run `delete from public.brevo_sync;`: that row lets ibexoft.com read new accounts for the DailyWins email list, which your own copy doesn't want. In production you never apply these by hand: the deploy workflow does it (see [DEPLOYMENT.md](DEPLOYMENT.md)).

### 4. Enable Google sign-in (optional)
1. Create an OAuth client in Google Cloud Console (Web application) with redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`.
2. In Supabase → Authentication → Providers → Google, paste the Client ID/Secret.
3. Add your app origins (e.g. `http://localhost:5173` and production URL) under Authentication → URL Configuration. If you sell Pro, also add `<production URL>/get-pro**` (see [WEBHOOK_SETUP.md](WEBHOOK_SETUP.md)).

### 5. Push reminders (optional)

Daily Wins can send a push notification at each user's chosen local time
(default 8:00 PM) reminding them to log a win. Delivery is handled by OneSignal;
the schedule is owned by `netlify/functions/evening-reminder.ts`, which runs
every 15 minutes and works out who is due in their own timezone.

**In the OneSignal dashboard:**

1. Create an app, then add the **Web** platform and choose the **Custom Code**
   integration type. (The service-worker path is set in `src/lib/onesignal.ts`;
   do *not* also fill in the dashboard's service-worker path fields — setting
   both conflicts.)
2. Fill in Site Details:
   - **Site Name** — `Daily Wins`. This doubles as the default notification title.
   - **Site URL** — your exact production origin, e.g. `https://dailywins.app`.
     It must match the origin the SDK initialises on, `www` included or excluded
     exactly as you serve it. A mismatch makes subscription fail silently.
   - **Default Icon URL** — a square icon on your domain, e.g.
     `https://<site>/icon-512.png`. OneSignal asks for 256×256; supply one at
     that size if it rejects the 512.
   - **Auto Resubscribe** — on.
3. Create a **second app** for local development with Site URL
   `http://localhost:5173`, and enable *"Treat HTTP localhost as HTTPS for
   testing"*. The production app's Site URL check rejects localhost.
4. From **Settings → Keys & IDs**, copy the **App ID** into
   `VITE_ONESIGNAL_APP_ID` and the **REST API Key** into `ONESIGNAL_REST_API_KEY`.

**Keys:** the App ID is public by design and ships in the client bundle. The
REST API Key is a secret — set it only in the Netlify dashboard, never with a
`VITE_` prefix, and never commit it.

**Service worker:** `public/onesignal/OneSignalSDKWorker.js` is served from this
origin alongside the app's own `public/sw.js`. After the first deploy, confirm
it is served as JavaScript rather than swallowed by the SPA redirect:

```bash
curl -I https://<site>/onesignal/OneSignalSDKWorker.js   # expect application/javascript
```

**Platform limits worth knowing:**

- HTTPS with a valid certificate is required (localhost excepted).
- **iOS/iPadOS needs 16.4+ *and* the app added to the Home Screen** — web push
  does not work in an iOS Safari tab. The settings toggle detects this and
  explains it. Android and desktop browsers subscribe directly.
- **Content blockers** (Brave Shields, uBlock Origin and similar) block the
  OneSignal SDK, which loads from `cdn.onesignal.com`. When it fails to load
  (or does not load within 10s), the toggle reports it as blocked and asks the
  user to allow the site and reload. It does not report "not supported".
  Reminders cannot reach that browser until the user does this.
- The reminder payload is deliberately generic and carries no personal data,
  because the Web SDK has no Identity Verification. See the migration header and
  `src/lib/onesignal.ts` for the reasoning.

### 6. Deploying

**Netlify environment variables.** Server-side values must be set in the Netlify dashboard
(Site settings → Environment variables), not in `.env`:

- `SUPABASE_SERVICE_ROLE_KEY` — required by *both* `evening-reminder` and `paddle-webhook`. Neither
  function works without it.
- `ONESIGNAL_REST_API_KEY` — mark as secret, functions scope.
- `VITE_ONESIGNAL_APP_ID` — needs the `builds` scope so it is inlined at build time.

Scheduled functions run **only on published production deploys**, never on deploy previews. After
deploying, check that `evening-reminder` is listed under Functions with its schedule, and that the
OneSignal worker is served as JavaScript rather than swallowed by the SPA redirect:

```bash
curl -I https://<site>/onesignal/OneSignalSDKWorker.js   # expect application/javascript
```

**Supabase.** Apply every file in `supabase/migrations/` — check which have actually been applied
rather than assuming. Nothing else is needed on the Supabase side: the reminder scheduler lives on
Netlify, so there is **no pg_cron, no pg_net and no Edge Functions** to configure.

### 7. Updates and caching

The service worker is generated by `vite-plugin-pwa` (Workbox) — see the `VitePWA` block in
`vite.config.ts`. This matters for correctness, not just offline support:

- Workbox writes a precache manifest with a **content revision per file**, so `dist/sw.js` changes
  whenever any asset changes. The browser detects the update, and the superseded precache (including
  the previous `index.html`) is dropped.
- `public/sw-legacy-cleanup.js` is imported by the generated worker purely to delete the pre-Workbox
  `daily-wins-*` caches left on existing installations. It can be removed once no installs remain on
  a pre-Workbox build.
- `registerType: 'prompt'` means a new worker installs and then *waits*, so nobody loses a half-typed
  win to a surprise reload. `src/components/UpdateBanner.tsx` offers a Reload button; if it is
  ignored, the waiting worker activates by itself once every tab is closed, so the update applies on
  next open.
- `netlify.toml` caches `/assets/*` (content-hashed by Vite) as `immutable` for a year, and forces
  revalidation of `/index.html`. Netlify additionally invalidates its own CDN cache on every deploy.

> Never make the entry document cache-first in a service worker. That is what pinned every returning
> user to the build they first loaded, and it is why the previous hand-rolled `public/sw.js` was
> replaced.

### 8. Run
```bash
npm run dev      # start the dev server (http://localhost:5173)
npm run build    # production build
npm run preview  # preview the production build
npm run lint     # run ESLint
npm test         # run unit tests (Vitest)
npm run typecheck:functions   # typecheck the Netlify functions
npm run ui:check # screenshot screens (phone/desktop × light/dark) to ui-shots/ + axe WCAG 2.2 AA scan
npm run build:extension       # build the browser extension to dist-extension/
npm run extension:check       # use the extension in Chromium against a fake Supabase; screenshots in extension-shots/
npm run typecheck:extension   # typecheck the browser extension
npm run typecheck:ui-check    # typecheck the ui:check fixtures against the database types
```

`ui:check` starts its own Vite dev server and uses Playwright's Chromium (run `npx playwright install chromium` once locally). It covers the signed-out screens (auth, with and without the install button, after checkout, account deletion) and the signed-in ones (timeline, insights, profile, the add-win sheet, search and filters, the category editor, the reminder and install prompts, the Add to Home Screen steps, the update banner, the intro tour, logging a win, the Pro sheet on the web and in the Google Play app, and a Get Pro link). Screens that scroll also get a `-full.png` covering the whole scroll area. Signed-in screens run against a fake Supabase inside the browser, fed by fixture scenarios in `scripts/ui-check/scenarios.mjs` (`default`, `free`, `empty`, `busy`, `error`, `offline`), so no account or secret is needed and the check never contacts a real Supabase project. It exits non-zero on serious or critical accessibility violations or on a Supabase call the fake can't answer. Options: `--only=timeline,add` limits screens, `--scenario=empty,busy` (or `all`) picks data, `--accent=forest` (or `all`) renders another brand accent, `--no-axe` skips the scan.

## 📁 Project Structure

```
daily-accomplishments/
├── .claude/skills/ui-ux/SKILL.md  # UI/UX playbook for Claude: design rules, checklist, Claude Design handoff
├── .github/workflows/
│   ├── ci.yml                     # PR checks: lint, tests, typecheck (functions, ui:check fixtures, extension), builds, migration dry-run
│   ├── deploy.yml                 # main: migrate, deploy to Netlify, tag + release
│   ├── extension-publish.yml      # main: sends a raised extension version to the Chrome and Edge stores
│   └── android.yml                # Google Play app: Bubblewrap TWA build -> signed .aab artifact
├── android/
│   ├── twa-manifest.json          # Play app (TWA) config: package, start URL, colors, signing alias
│   └── README.md                  # Building, signing, assetlinks and the no-checkout rule
├── extension/                     # Browser extension (Chrome, Edge): popup, service worker, manifest, README
├── public/
│   ├── manifest.json              # PWA manifest
│   ├── .well-known/assetlinks.json # Digital Asset Links: lets the Play app open full screen; keeps Get Pro links out of it
│   ├── sw-legacy-cleanup.js       # Deletes pre-Workbox caches (imported by the generated SW)
│   ├── onesignal/                 # OneSignal service worker
│   ├── favicon.svg / .ico         # Brand favicons (all devices)
│   ├── favicon-16x16/32x32.png
│   ├── apple-touch-icon.png       # iOS home-screen icon
│   └── icon-192/512.png           # PWA install icons
├── src/
│   ├── components/
│   │   ├── dw/                    # DailyWins app UI
│   │   │   ├── AppShell.tsx       # Responsive shell (sidebar / tab bar / FAB)
│   │   │   ├── WinsProvider.tsx   # State, Supabase + offline wiring, toast/confetti
│   │   │   ├── useDW.ts           # Hook for the WinsProvider context
│   │   │   ├── components.tsx     # Entry card, composer, form, chips, avatar
│   │   │   ├── screens.tsx        # Timeline (search/filter) + Insights
│   │   │   ├── screens2.tsx       # Profile + Empty
│   │   │   ├── CategorySheet.tsx  # Add / edit / delete categories
│   │   │   ├── StatusPage.tsx     # One-message page (checkout success)
│   │   │   ├── ProSheet.tsx       # What Pro adds, prices, checkout (no prices in the Play app)
│   │   │   ├── PushPrompt.tsx     # One-time push reminder opt-in
│   │   │   ├── InstallSteps.tsx   # Add to Home Screen / Add to Dock steps sheet
│   │   │   ├── useInstallAction.tsx # Shared "Install app" button behavior
│   │   │   ├── Auth.tsx           # Email/password + Google auth
│   │   │   ├── Onboarding.tsx     # 3-step intro: first run after signup, replayable overlay
│   │   │   ├── icons.tsx          # Icon set + brand mark + category glyphs
│   │   │   ├── keys.ts            # Keyboard-shortcut helpers
│   │   │   └── useDevice.ts       # Responsive + theme hooks
│   │   ├── InstallPrompt.tsx      # One-time PWA install nudge (Chromium)
│   │   ├── UpdateBanner.tsx       # "A new version is ready" reload banner
│   │   ├── OwnLinks.tsx           # Support and credit links (safe in the Play app)
│   │   └── OfflineIndicator.tsx   # Offline / pending-sync status pill (mounted in AppShell)
│   ├── lib/
│   │   ├── supabase.ts            # Supabase client + types
│   │   ├── offline.ts             # IndexedDB offline manager + sync
│   │   ├── winsData.ts            # Date/stat/filter helpers (streak, charts, grouping, search)
│   │   ├── categories.ts          # User categories: colors, icons, CRUD, defaults
│   │   ├── userSettings.ts        # Notification preferences + timezone
│   │   ├── onesignal.ts           # OneSignal web push wrapper
│   │   ├── install.ts             # PWA install mode per browser + beforeinstallprompt capture
│   │   ├── playBuild.ts           # Detects the Google Play app (hides checkout entry points there)
│   │   ├── onboarding.ts          # Intro "seen" flag, first-sign-in detection, ?tour=1
│   │   ├── analytics.ts           # Google Analytics helpers
│   │   ├── links.ts               # ibexoft.com / jawaid.dev links with UTM tags
│   │   ├── plan.ts                # Free and Pro: limits, prices, the account's plan
│   │   ├── checkoutIntent.ts      # Get Pro links, kept across sign-in
│   │   └── paddle.ts              # Opens the Paddle checkout (optional)
│   ├── pages/                     # Checkout success, account deletion
│   ├── styles/dailywins.css       # Design tokens + component styles
│   ├── App.tsx                    # Routing + auth/onboarding flow
│   └── main.tsx                   # Entry point
├── supabase/migrations/           # Database schema (applied by the deploy workflow)
├── netlify/functions/
│   ├── evening-reminder.ts        # Scheduled (every 15 min) push reminder sender
│   └── paddle-webhook.ts          # Paddle subscription webhook (optional)
├── netlify/lib/paddle.ts          # Webhook signature check and event-to-plan rules
├── netlify/lib/*.test.ts          # Webhook tests (kept out of functions/, where every file is deployed)
├── scripts/
│   ├── check-build-env.mjs        # Fails the Netlify build if required VITE_* vars are missing
│   ├── extension-check.mjs        # npm run extension:check: uses the built extension in Chromium, screenshots + axe
│   ├── publish-extension.mjs      # Uploads and submits the extension to the stores (run by extension-publish.yml)
│   ├── ui-check.mjs               # npm run ui:check: screenshots + axe accessibility scan
│   └── ui-check/                  # Fake Supabase, fixture scenarios and a PWA-update stub for ui:check
└── vite.config.ts                 # Vite + PWA (Workbox) config; injects __APP_VERSION__
```
(Unit tests sit beside the code as `*.test.ts`.)

## 🗄️ Database Schema

Simplified; the migrations in `supabase/migrations/` are the source of truth.

```sql
-- Your wins
accomplishments (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id),
  text text NOT NULL,
  category_id uuid NOT NULL REFERENCES categories(id),
  category text,              -- legacy text key (work|personal|learning|health), kept in sync by a trigger
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
)

-- User-managed categories (four defaults seeded per user; max 20 per user)
categories (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id),
  name text, color text, icon text, position int,
  legacy_key text             -- maps defaults to the old text values
)

-- Notification preferences (created lazily on first load)
user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  push_alias uuid,            -- opaque OneSignal external ID, never client-writable
  push_enabled boolean,
  evening_reminder_enabled boolean,
  reminder_local_time time,   -- quarter hours only
  timezone text,
  weekly_digest_enabled boolean,
  push_unreachable_since timestamptz
)

-- Reminder send ledger (server-only; RLS with no policies)
notification_log (...)

-- Which new accounts have been handed to Brevo (server-only; RLS with no policies)
brevo_signups (user_id uuid PRIMARY KEY, result text, done_at timestamptz)
brevo_sync (key_sha256 text, since timestamptz)   -- one row

-- Subscription state (auto-created on signup; written by the Paddle webhook, or by
-- hand for free Pro: see WEBHOOK_SETUP.md)
profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id),
  subscription_status text,   -- free | active | cancelled | past_due
  subscription_plan text,     -- free | pro
  paddle_customer_id text,
  paddle_transaction_id text, -- unused
  paddle_subscription_id text,
  current_period_ends_at timestamptz,
  cancel_at timestamptz,      -- set while a cancellation is scheduled
  paddle_event_at timestamptz, -- newest Paddle event applied
  ...
)
```
`accomplishments`, `categories`, `user_settings` and `profiles` enforce Row Level Security so users only ever see their own rows. `notification_log`, `brevo_signups` and `brevo_sync` are reachable only through the service role. Reminder scheduling and category deletion go through Postgres functions (`claim_due_evening_reminders`, `delete_category`, and others). New accounts join the DailyWins email list in Brevo through `brevo_signups()`: see [DEPLOYMENT.md](DEPLOYMENT.md#new-accounts-and-brevo).

## 🔄 Offline Behavior

- All wins are cached in **IndexedDB**; adds/edits/deletes apply optimistically.
- When offline, or when the server rejects a write, the operation is queued and replayed on reconnect via **background sync** (or **Sync now**). The app tells you the change was saved on this device rather than confirming it reached the server, and the status pill counts what's pending.
- If your wins can't be loaded from the server, the timeline, Insights and Profile say so and offer **Try again**, showing any wins cached on this device meanwhile.
- Insights and the timeline are computed from your full local history, so the app stays useful with no connection.

## 🎨 Customization

- **Theme & tokens** — Edit `src/styles/dailywins.css`. Accent palettes and category colors are defined as CSS custom properties (category accents use OKLCH).
- **Categories** — Users manage their own in the app (Profile → Categories). The available colors and icons, the per-user limit and the default set live in `src/lib/categories.ts`; the color/icon lists must match the CHECK constraints in `supabase/migrations/20260929120000_user_categories.sql`, and the glyphs are in `src/components/dw/icons.tsx`.

## 🚀 Deployment

Production is deployed only by GitHub Actions from `main`: migrations are applied with the Supabase CLI, then the site and functions are deployed to Netlify. Pull requests run lint, tests, a function typecheck, a build and a read-only migration dry-run. Versions are calendar-based (`YYYY.MM.DD.N`), generated on deploy and never edited by hand. Full details, required secrets and rules for schema changes are in [DEPLOYMENT.md](DEPLOYMENT.md).

## 🤝 Contributing

1. Fork and branch: `git checkout -b feature/your-feature`
2. Commit your changes, updating the README and other docs to match (see `CLAUDE.md`)
3. Open a pull request against `main`; CI must pass

## 📄 License

MIT — see [LICENSE](LICENSE).

## 🙏 Credits

Developed with ❤️ by [Jawaid](https://jawaid.dev) · Powered 🚀 by [Ibexoft](https://ibexoft.com)
Backend by [Supabase](https://supabase.com) · Hosted on [Netlify](https://netlify.com)

---

*Record what you actually got done — and watch your momentum build.*
