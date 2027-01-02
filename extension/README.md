# DailyWins browser extension

A toolbar popup for Chrome and Microsoft Edge that logs a win without opening
DailyWins. One build serves both stores.

## What it does

- **Log a win**: text, category, today or yesterday. `Alt+Shift+W` opens the
  popup (people can change it in the browser's shortcut settings) and
  `Ctrl/⌘ + Enter` saves.
- **Right-click selected text** → *Log "…" as a win* puts the text in the popup.
- **Shows** the streak, this week's count and today's wins.
- **Never loses a win**: each win is saved on the device first, then sent. The
  service worker retries once a minute until the server has it.
- **Free accounts** see a Get Pro link to the website's checkout. Nothing in the
  extension itself is limited by plan.

It has no analytics and no access to the pages people visit: the only page
content it gets is the text someone selects and sends through the menu.

## How it fits together

| File | Purpose |
|---|---|
| `public/manifest.json` | Manifest V3. **The version is raised here by hand**, and raising it is what publishes an update (below); it is separate from the web app's calendar version |
| `src/popup.tsx`, `popup.css` | The popup, built from the app's icons and `dailywins.css` |
| `src/background.ts` | Service worker: right-click menu, Google sign-in, retries |
| `src/queue.ts` | Wins waiting to reach the server |
| `src/google.ts` | Google sign-in through `chrome.identity` |
| `src/supabase.ts` | Supabase client with its session in `chrome.storage`; the build swaps it in for `src/lib/supabase.ts` |
| `src/summary.ts`, `draft.ts`, `links.ts` | Streak and today's list, the unsaved text, links with UTM tags |

Permissions: `storage` (session, unsaved text, waiting wins), `identity` (Google
sign-in), `contextMenus` (the right-click item), `alarms` (retries). No host
permissions: Supabase allows requests from any origin.

## Build and try it

```bash
npm run build:extension    # needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, as the app does
npm run extension:check    # uses it in Chromium against a fake server
```

Then open `chrome://extensions` (or `edge://extensions`), turn on Developer mode,
choose **Load unpacked** and pick `dist-extension/`.

## Publishing an update

Raise `version` in `public/manifest.json` in the pull request. When it merges to
`main`, `.github/workflows/extension-publish.yml` checks the extension, packages it,
waits for the app's own deploy of that merge to succeed, and submits it to both
stores. A merge that doesn't raise the version sends nothing.

- Both stores still review each update before people get it.
- Only the package is sent. Store text, screenshots and privacy answers are edited
  in the [Chrome dashboard](https://chrome.google.com/webstore/devconsole/) and
  [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/overview).
  No reviewer notes are sent with an Edge update.
- The stores are separate jobs, so one can fail while the other goes through. The
  failed job says why. After fixing it, use **Re-run failed jobs** on that run.
- If the app's deploy fails or is replaced by a newer one, nothing is sent. Once the
  site is up to date, run the workflow by hand with **publish**.
- If a store is still reviewing an earlier version, the new one is not submitted.
  Re-run that store's job when the review is finished, or run the workflow by hand
  with **publish** and that store picked. The two stores can be on different versions.
- To upload by hand instead, zip the contents of `dist-extension/` with
  `manifest.json` at the top level, or download the `extension` artifact of the run.

### Store keys

In GitHub, Settings > Environments > `extension-stores`, with *Deployment branches*
limited to `main`, as **environment secrets**:

| Secret | Where it comes from |
|---|---|
| `CHROME_PUBLISHER_ID` | Chrome dashboard > Publisher > Settings |
| `CHROME_SERVICE_ACCOUNT_KEY` | The whole `.json` key file of a Google Cloud service account, in a project with the Chrome Web Store API enabled. Its email address is added in the Chrome dashboard > Account. Chrome allows one service account per publisher, so SpendLess uses the same one |
| `EDGE_CLIENT_ID`, `EDGE_API_KEY` | Partner Center > Microsoft Edge > Publish API. **The key expires** on the date shown there; create a new one and replace the secret |

After adding or replacing a key, run the workflow by hand with **check keys**. It
changes nothing in the stores.

## Google sign-in needs the extension's address

Google sign-in returns to `https://<extension id>.chromiumapp.org/`. Each store
gives the extension its own ID when the first draft is uploaded, and an unpacked
copy has another one. Add the exact address of each to Supabase →
Authentication → URL Configuration → Redirect URLs. Don't add a wildcard for
`chromiumapp.org`: it would let any extension receive sign-ins. Email sign-in
works without this.

## If the Supabase keys change

The public key is inside the published package. Set the new one in
`.github/workflows/extension-publish.yml`, ship an extension version with it and
give people a few days to receive it before turning the old key off, or installed
copies stop working.
