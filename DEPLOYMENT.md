# Deployment

Production (https://dailywins.ibexoft.com) is deployed **only** by GitHub
Actions from the `main` branch. Nothing else deploys or changes the schema.

| When | Workflow | What it does |
|---|---|---|
| Pull request into `main` | `.github/workflows/ci.yml` | lint, tests, function typecheck, build; `supabase db push --dry-run` against production (read-only) |
| Push to `main` | `.github/workflows/deploy.yml` | `supabase db push`, then `netlify deploy --prod` (builds with Netlify's production env vars) |
| PR or push touching `android/**`, or run by hand | `.github/workflows/android.yml` | Builds the Google Play app (Bubblewrap TWA) as a signed `.aab` artifact; uploading it to Play is manual. See [android/README.md](android/README.md) |
| Push to `main` that raises the version in `extension/public/manifest.json`, or run by hand | `.github/workflows/extension-publish.yml` | Submits the browser extension to the Chrome and Edge stores. See [extension/README.md](extension/README.md) |

Each Netlify deploy's message starts with the version and commit SHA
(`v1.4.2 <sha>: ...`), so the live version is always traceable to a commit.

## Versioning

Calendar versions, `YYYY.MM.DD.N` (e.g. `2026.09.29.2`): today's **UTC** date
plus N, the deploy count for that day. It is generated on every deploy, so
nobody bumps anything and PRs never touch it. The workflow bakes it into the
build (shown in the profile footer), and after Netlify succeeds pushes the
`vYYYY.MM.DD.N` tag and creates a GitHub Release with generated notes. A
failed deploy consumes no tag. `package.json`'s `version` in git is a
`0.0.0` placeholder; CI stamps the real one into its working tree only.

## Rules

- **Change the schema only by adding a file to `supabase/migrations/`**
  (`supabase migration new <name>`), merged through a PR. Never apply SQL
  to production by hand, from the dashboard, or through an AI tool's
  "apply migration" action — those record a different version than the
  file, and the next deploy fails.
- **Migrations must be backward compatible.** They run before the new code
  is deployed, and if the deploy step fails the old code keeps running on
  the new schema. Add first; drop or rename only once no deployed code uses
  the old shape.
- **Never edit or rename a migration that has been applied.** Fix forward
  with a new migration.
- The `migrations` CI check failing means `supabase/migrations/` and
  production's history disagree. Fix the files; do not run
  `supabase migration repair` against production without understanding why.

## Secrets (GitHub > Settings > Secrets and variables > Actions)

| Name | What |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Supabase personal access token (Account > Access Tokens). No database password is needed. |
| `NETLIFY_AUTH_TOKEN` | Netlify personal access token |
| `NETLIFY_SITE_ID` | Netlify project ID |

The browser extension's store keys are in the `extension-stores` environment
instead; [extension/README.md](extension/README.md) lists them.

App configuration (`VITE_*`, `SUPABASE_SERVICE_ROLE_KEY`,
`ONESIGNAL_REST_API_KEY`, `PADDLE_WEBHOOK_SECRET`) lives in Netlify's
environment variables, not in GitHub. The build fails early if a required
`VITE_*` variable is missing (`scripts/check-build-env.mjs`).

## New accounts and Brevo

Every new account joins the DailyWins list in Brevo (list 13) within about 15
minutes. The sign-in screen says so. Subscriptions are managed in Brevo, and
someone who unsubscribed there is not added again.

ibexoft.com does the work, because Brevo accepts API calls only from known
server addresses. A code snippet there calls the database function
`brevo_signups()` with a key, adds the accounts it gets back to Brevo, and
reports them done. Status, errors and a *Check now* button are in WordPress
under **Settings > App sign-ups to Brevo**.

- The database holds only the key's SHA-256 (`brevo_sync.key_sha256`). If the
  site ever makes a new key, copy the fingerprint from that settings page into
  that column.
- Accounts created before `brevo_sync.since` (an hour after the migration ran, so
  the sign-in screen's notice is live first) are never handed out. If the deploy
  that brings this migration fails after it, set `since` later, to when the
  notice is live.
- To pause it, switch the snippet off in WordPress. Accounts created meanwhile
  are added when it is switched on again.
- In a copy of DailyWins on another Supabase project, run
  `delete from public.brevo_sync;` after the migrations. Without that row the
  function answers nobody; with it, ibexoft.com's key would work there.
- When someone asks for their account to be deleted, delete their contact in
  Brevo too, after the account (the sync could add a waiting account back).

## Manual redeploy

GitHub > Actions > Deploy > Run workflow (branch `main`).
