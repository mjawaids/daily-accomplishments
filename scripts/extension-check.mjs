/* npm run extension:check: builds the browser extension against a fake Supabase
   on localhost, loads it into Chromium and uses it the way a person would.
   Saves screenshots to extension-shots/ and fails on a broken flow, a console
   error or a serious accessibility issue. No account, secret or real project is
   involved. The Google window is a stand-in that approves at once. */
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { SCENARIOS, USER } from './ui-check/scenarios.mjs';

const PORT = 54399;
const OUT = 'extension-shots';
const DIST = mkdtempSync(join(tmpdir(), 'dw-ext-'));
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// ---- fake Supabase ---------------------------------------------------------
let db;
let down = false;
let authorizeRequest = null;
const resetDb = (name) => {
  const s = SCENARIOS[name];
  db = {
    accomplishments: structuredClone(s.accomplishments),
    categories: structuredClone(s.categories),
    profiles: s.profile ? [structuredClone(s.profile)] : [],
  };
};
const user = { ...USER, aud: 'authenticated', role: 'authenticated', app_metadata: {}, identities: [] };
let refreshes = 0;
const session = (expiresIn = 3600) => ({
  access_token: 'token',
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: expiresIn,
  expires_at: Math.floor(Date.now() / 1000) + expiresIn,
  user,
});

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const json = (status, body) => {
    res.writeHead(status, { ...cors, 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'OPTIONS') return json(200, {});
  if (down) return req.socket.destroy();
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : null;

  if (url.pathname === '/auth/v1/authorize') {
    authorizeRequest = Object.fromEntries(url.searchParams);
    res.writeHead(302, { location: `${url.searchParams.get('redirect_to')}?code=test-code` });
    return res.end();
  }
  if (url.pathname === '/auth/v1/token') {
    const grant = url.searchParams.get('grant_type');
    if (grant === 'refresh_token') refreshes++;
    if (grant === 'pkce' && !(body.auth_code === 'test-code' && body.code_verifier)) return json(400, { msg: 'bad code' });
    if (grant === 'password' && body.password !== 'correct horse')
      return json(400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
    return json(200, session());
  }
  if (url.pathname === '/auth/v1/logout') return json(200, {});
  const rows = db[url.pathname.replace('/rest/v1/', '')];
  if (!rows) return json(501, { message: `no fixture for ${req.method} ${url.pathname}` });
  if (req.method === 'POST') {
    const row = Array.isArray(body) ? body[0] : body;
    if (rows.some((r) => r.id === row.id)) return json(409, { code: '23505', message: 'duplicate key' });
    rows.push({ category: null, ...row });
    return json(201, null);
  }
  let out = rows;
  for (const [key, value] of url.searchParams) {
    const m = /^(eq|gte)\.(.*)$/.exec(value);
    if (m && key !== 'order') out = out.filter((r) => (m[1] === 'eq' ? String(r[key]) === m[2] : r[key] >= m[2]));
  }
  if (url.searchParams.get('order')?.startsWith('created_at.desc')) out = [...out].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const offset = Number(url.searchParams.get('offset') ?? 0);
  return json(200, out.slice(offset, offset + Number(url.searchParams.get('limit') ?? 1000)));
});
await new Promise((done) => server.listen(PORT, '127.0.0.1', done));

// ---- build and load ----------------------------------------------------------
execFileSync('npx', ['vite', 'build', '-c', 'extension/vite.config.ts', '--outDir', DIST, '--logLevel', 'warn'], {
  stdio: 'inherit',
  env: { ...process.env, VITE_SUPABASE_URL: `http://127.0.0.1:${PORT}`, VITE_SUPABASE_ANON_KEY: 'extension-check' },
});

const profile = mkdtempSync(join(tmpdir(), 'dw-profile-'));
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 380, height: 600 },
  deviceScaleFactor: 2,
  args: [
    `--disable-extensions-except=${resolve(DIST)}`,
    `--load-extension=${resolve(DIST)}`,
    // Reaching a server on this computer would otherwise need a prompt.
    '--disable-features=LocalNetworkAccessChecks',
  ],
});
const problems = [];
const passed = [];
let expectErrors = false;

async function openPopup(theme = 'light') {
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !expectErrors && problems.push(`console: ${m.text()}`));
  await page.goto(popupUrl);
  return page;
}
async function shot(page, name) {
  await page.locator('.dw-ext').screenshot({ path: `${OUT}/${name}.png` });
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  if (wide > 380) problems.push(`${name}: ${wide}px wide, scrolls sideways`);
  const tall = await page.evaluate(() => document.querySelector('.dw-ext').scrollHeight);
  if (tall > 600) problems.push(`${name}: ${tall}px tall, browsers cut popups at 600px`);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  for (const v of violations)
    if (['serious', 'critical'].includes(v.impact)) problems.push(`${name}: axe ${v.id} at ${v.nodes[0].target.join(' ')}`);
}
async function step(name, run) {
  await run();
  passed.push(name);
}
const signedIn = (page) => page.getByRole('button', { name: 'Sign out' }).waitFor({ timeout: 10000 });

let popupUrl;
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  popupUrl = new URL('/popup.html', worker.url()).href;
  worker.on('console', (m) => m.type() === 'error' && !expectErrors && problems.push(`worker: ${m.text()}`));
  const clearSession = () => worker.evaluate(() => chrome.storage.local.clear());

  await step('signed out, and a wrong password is explained', async () => {
    resetDb('free');
    for (const theme of ['light', 'dark']) {
      const page = await openPopup(theme);
      await page.getByRole('button', { name: 'Sign in' }).waitFor();
      await shot(page, `signin-${theme}`);
      if (theme === 'dark') {
        await page.getByLabel('Email').fill(USER.email);
        await page.getByLabel('Password').fill('wrong');
        expectErrors = true; // the browser logs the 400 itself
        await page.getByRole('button', { name: 'Sign in' }).click();
        await page.getByRole('alert').getByText('Invalid login credentials').waitFor();
        expectErrors = false;
        await shot(page, 'signin-error-dark');
      }
      await page.close();
    }
  });

  await step('email sign-in, log a win, find it in the list and the database', async () => {
    const page = await openPopup();
    await page.getByLabel('Email').fill(USER.email);
    await page.getByLabel('Password').fill('correct horse');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await signedIn(page);
    await page.getByRole('link', { name: /Get Pro/ }).waitFor();
    await page.getByText('5 day streak').waitFor();
    const before = db.accomplishments.length;
    await page.getByLabel('What did you get done?').fill('Sent the proposal to the new client');
    await page.getByRole('button', { name: 'Learning' }).click();
    await shot(page, 'typing-light');
    await page.keyboard.press('Tab');
    await page.getByLabel('What did you get done?').press('Control+Enter');
    await page.getByText('Win logged').waitFor();
    await page.getByRole('listitem').filter({ hasText: 'Sent the proposal' }).waitFor();
    assert.equal(db.accomplishments.length, before + 1);
    const row = db.accomplishments.at(-1);
    assert.equal(row.user_id, USER.id);
    assert.equal(row.category_id, SCENARIOS.free.categories[2].id);
    await shot(page, 'logged-light');

    await page.getByLabel('What did you get done?').fill('Called the bank');
    await page.getByRole('button', { name: 'Yesterday' }).click();
    await page.getByRole('button', { name: 'Log win' }).click();
    await page.getByText('Win logged').waitFor();
    const age = Date.now() - Date.parse(db.accomplishments.at(-1).created_at);
    assert.ok(Math.abs(age - 86400000) < 60000, `expected yesterday, got ${age}ms ago`);
    await page.close();
  });

  await step('a draft survives closing the popup', async () => {
    let page = await openPopup();
    await page.getByLabel('What did you get done?').fill('Half a thought');
    await page.waitForTimeout(200);
    await page.close();
    page = await openPopup();
    await page.waitForFunction(() => document.querySelector('textarea')?.value === 'Half a thought');
    await page.getByLabel('What did you get done?').fill('');
    await page.close();
  });

  await step('selected text from the right-click menu lands in the composer', async () => {
    const page = await openPopup();
    await signedIn(page);
    // The menu itself is drawn by the browser, so hand the worker its click.
    await worker.evaluate(() =>
      chrome.contextMenus.onClicked.dispatch({ menuItemId: 'dw-log-selection', selectionText: '  Closed ticket\n 4127 ' })
    );
    await page.waitForTimeout(500);
    await page.close();
    const again = await openPopup();
    await again.waitForFunction(() => document.querySelector('textarea')?.value === 'Closed ticket 4127');
    await again.getByLabel('What did you get done?').fill('');
    await again.close();
  });

  await step('server unreachable: the win is kept, then the service worker sends it once', async () => {
    const page = await openPopup();
    await signedIn(page);
    await page.waitForTimeout(500);
    const before = db.accomplishments.length;
    expectErrors = true;
    down = true;
    await page.getByLabel('What did you get done?').fill('Fixed it on the train');
    await page.getByRole('button', { name: 'Log win' }).click();
    await page.getByText('Saved on this device').waitFor({ timeout: 20000 });
    await page.getByText('Waiting to sync').waitFor();
    await shot(page, 'queued-light');
    assert.equal(db.accomplishments.length, before);
    assert.ok(await worker.evaluate(() => chrome.alarms.get('dw-send-queue')), 'no retry alarm');
    down = false;
    // What the alarm does a minute later.
    await worker.evaluate(() => chrome.alarms.create('dw-send-queue', { when: Date.now() + 100 }));
    for (let i = 0; i < 60 && db.accomplishments.length === before; i++) await new Promise((r) => setTimeout(r, 500));
    await new Promise((r) => setTimeout(r, 1000));
    expectErrors = false;
    assert.equal(db.accomplishments.length, before + 1);
    // The popup stayed open: the win is still listed, no longer waiting.
    await page.getByText('Win logged').waitFor();
    await page.getByRole('listitem').filter({ hasText: 'Fixed it on the train' }).waitFor();
    assert.equal(await page.getByText('Waiting to sync').count(), 0);
    await page.close();
    assert.equal(await worker.evaluate(() => chrome.alarms.get('dw-send-queue')), undefined);
  });

  await step('an expired session is renewed', async () => {
    await worker.evaluate(async () => {
      const { dw_session } = await chrome.storage.local.get('dw_session');
      const s = JSON.parse(dw_session);
      s.expires_at = Math.floor(Date.now() / 1000) - 60;
      await chrome.storage.local.set({ dw_session: JSON.stringify(s) });
    });
    const before = refreshes;
    const page = await openPopup();
    await page.getByText(/wins this week/).waitFor();
    await page.waitForTimeout(500);
    assert.equal(refreshes, before + 1);
    await page.close();
  });

  await step('opened offline: old numbers are labelled, and it recovers by itself', async () => {
    expectErrors = true;
    await context.setOffline(true);
    const page = await openPopup();
    await page.getByText("Couldn't refresh").waitFor({ timeout: 10000 });
    await shot(page, 'offline-light');
    await context.setOffline(false);
    await page.getByText("Couldn't refresh").waitFor({ state: 'detached', timeout: 10000 });
    await page.close();
    expectErrors = false;
  });

  await step('signing out works at once with the server unreachable', async () => {
    const page = await openPopup();
    await signedIn(page);
    await page.waitForTimeout(500);
    expectErrors = true;
    down = true;
    await page.getByLabel('What did you get done?').fill('Logged just before leaving');
    await page.getByRole('button', { name: 'Log win' }).click();
    await page.getByText('Saved on this device').waitFor({ timeout: 10000 });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByText("1 win hasn't synced yet").waitFor();
    await shot(page, 'sign-out-warning-light');
    await page.getByRole('button', { name: 'Sign out anyway' }).click();
    await page.getByRole('button', { name: 'Continue with Google' }).waitFor({ timeout: 2000 });
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => localStorage.length), 0, 'account data left behind');
    assert.equal(await worker.evaluate(async () => (await chrome.storage.local.get('dw_session')).dw_session), undefined);
    down = false;
    await page.close();
    expectErrors = false;
  });

  await step('Google sign-in through the service worker', async () => {
    const page = await openPopup();
    await page.getByRole('button', { name: 'Continue with Google' }).click();
    await signedIn(page);
    assert.equal(authorizeRequest.provider, 'google');
    assert.match(authorizeRequest.redirect_to, /^https:\/\/[a-p]{32}\.chromiumapp\.org\/$/);
    assert.ok(authorizeRequest.code_challenge, 'sign-in without PKCE');
    // The win that was waiting when this account signed out goes through now.
    await page.getByRole('listitem').filter({ hasText: 'Logged just before leaving' }).waitFor();
    assert.ok(db.accomplishments.some((w) => w.text === 'Logged just before leaving'));
    await page.close();
  });

  await step('empty, dark, Pro and 20-category accounts', async () => {
    for (const [scenario, theme] of [['free', 'dark'], ['empty', 'light'], ['busy', 'light'], ['busy', 'dark']]) {
      resetDb(scenario);
      const page = await openPopup(theme);
      await signedIn(page);
      await page.getByText(/wins? this week/).waitFor();
      await page.waitForTimeout(600);
      assert.equal(await page.getByRole('link', { name: /Get Pro/ }).count(), scenario === 'free' ? 1 : 0);
      await shot(page, `${scenario}-${theme}`);
      await page.close();
    }
  });
  await clearSession();
} catch (err) {
  problems.push(`after "${passed.at(-1) ?? 'start'}": ${err.stack}`);
} finally {
  await context.close();
  server.close();
  rmSync(profile, { recursive: true, force: true });
  rmSync(DIST, { recursive: true, force: true });
}

for (const name of passed) console.log(`ok  ${name}`);
for (const p of problems) console.log(`FAIL  ${p}`);
console.log(problems.length ? `${problems.length} problem(s).` : `All good. Screenshots are in ${OUT}/.`);
process.exit(problems.length ? 1 : 0);
