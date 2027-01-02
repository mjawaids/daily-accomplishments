/* Sends the browser extension to the Chrome Web Store and Microsoft Edge
   Add-ons. Run by .github/workflows/extension-publish.yml; setup and what to do
   when a store refuses are in extension/README.md.

     node scripts/publish-extension.mjs raised <commit>        was the version raised since then?
     node scripts/publish-extension.mjs check <chrome|edge>    do the keys work? changes nothing
     node scripts/publish-extension.mjs publish <chrome|edge> <zip>

   Chrome: https://developer.chrome.com/docs/webstore/using-api
   Edge:   https://learn.microsoft.com/microsoft-edge/extensions/update/api/using-addons-api

   No dependencies, so the job that holds the store keys installs no packages. */
import { execFileSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MANIFEST = 'extension/public/manifest.json';
const CHROME = 'https://chromewebstore.googleapis.com';
const EDGE = 'https://api.addons.microsoftedge.microsoft.com';
const POLLS = 60; // five minutes, at five seconds each
const wait = () => new Promise((done) => setTimeout(done, 5000));

/** 1.10.0 is newer than 1.9.0, and 1.0 equals 1.0.0. */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff) return Math.sign(diff);
  }
  return 0;
}

function need(env, names) {
  const missing = names.filter((name) => !env[name]?.trim());
  if (missing.length) {
    throw new Error(`Missing ${missing.join(', ')}. Add to the extension-stores environment: see extension/README.md, "Store keys".`);
  }
  return names.map((name) => env[name].trim());
}

/* Only reads are repeated: a repeated upload or submission could count twice. */
async function request(ctx, what, url, options = {}) {
  const tries = (options.method ?? 'GET') === 'GET' ? 4 : 1;
  for (let i = 1; ; i++) {
    let res, text;
    try {
      res = await ctx.fetch(url, { ...options, signal: AbortSignal.timeout(120_000) });
      text = await res.text();
    } catch (error) {
      res = null;
      if (i >= tries) throw new Error(`${what}: no answer (${error.message}).`);
    }
    const busy = res && (res.status >= 500 || [408, 429].includes(res.status));
    if (res && (!busy || i >= tries)) {
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {
        // Not JSON (Edge answers some requests with an empty body).
      }
      return { status: res.status, ok: res.ok, headers: res.headers, text, body };
    }
    await ctx.wait();
  }
}

const refused = (what, res) => new Error(`${what} failed (HTTP ${res.status}): ${res.text.slice(0, 1500) || 'no details'}`);

// ---- Chrome Web Store ---------------------------------------------------------

async function chromeToken(ctx, keyJson) {
  let key, signature, claims;
  try {
    key = JSON.parse(keyJson);
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    claims = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
      iss: key.client_email,
      scope: 'https://www.googleapis.com/auth/chromewebstore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })}`;
    signature = createSign('RSA-SHA256').update(claims).sign(key.private_key, 'base64url');
  } catch {
    // The real error can quote part of the key, so it is left out.
    throw new Error('CHROME_SERVICE_ACCOUNT_KEY is not a service account key. Paste the whole .json file Google Cloud downloaded.');
  }
  const res = await request(ctx, 'Google sign-in', 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${claims}.${signature}` }),
  });
  if (!res.ok || !res.body?.access_token) throw refused('Google sign-in', res);
  if (ctx.env.GITHUB_ACTIONS) ctx.log(`::add-mask::${res.body.access_token}`);
  return res.body.access_token;
}

const revisionVersions = (revision) => (revision?.distributionChannels ?? []).map((channel) => channel.crxVersion);

async function chromeSession(ctx) {
  const [id, publisher, key] = need(ctx.env, ['CHROME_EXTENSION_ID', 'CHROME_PUBLISHER_ID', 'CHROME_SERVICE_ACCOUNT_KEY']);
  const headers = { Authorization: `Bearer ${await chromeToken(ctx, key)}` };
  const item = `v2/publishers/${publisher}/items/${id}`;
  const status = async () => {
    const res = await request(ctx, 'Chrome status', `${CHROME}/${item}:fetchStatus`, { headers });
    if (!res.ok || !res.body) throw refused('Chrome status', res);
    return res.body;
  };
  return { headers, item, status };
}

const describeChrome = (status) => {
  const part = (label, revision) =>
    revision ? `${label} ${revisionVersions(revision).join(', ') || 'unknown version'} (${revision.state})` : `${label} nothing`;
  return `${part('published:', status.publishedItemRevisionStatus)}; ${part('submitted:', status.submittedItemRevisionStatus)}`;
};

async function checkChrome(ctx) {
  const { status } = await chromeSession(ctx);
  return `The Chrome keys work. In the store now: ${describeChrome(await status())}.`;
}

async function publishChrome(ctx, zip, version) {
  const { headers, item, status } = await chromeSession(ctx);
  const before = await status();
  if (before.takenDown) throw new Error('Chrome has taken this extension down. Open the developer dashboard to see why.');
  if (before.warned) ctx.log('::warning::Chrome has sent a policy warning for this extension. Open the developer dashboard.');

  if (revisionVersions(before.publishedItemRevisionStatus).includes(version)) return `Chrome already has ${version} live. Nothing sent.`;
  const submitted = before.submittedItemRevisionStatus;
  if (['PENDING_REVIEW', 'STAGED'].includes(submitted?.state)) {
    const waiting = revisionVersions(submitted);
    if (waiting.includes(version)) return `Chrome already has ${version} (${submitted.state}). Nothing sent.`;
    throw new Error(
      `Chrome still has an earlier version (${waiting.join(', ') || 'unknown'}, ${submitted.state}), so ${version} was not sent. ` +
        'When that one is finished, run this workflow by hand with publish and chrome.',
    );
  }

  const upload = await request(ctx, 'Chrome upload', `${CHROME}/upload/${item}:upload`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/zip' },
    body: zip,
  });
  if (!upload.ok) throw refused('Chrome upload', upload);
  let state = upload.body?.uploadState;
  for (let i = 0; /IN_PROGRESS$/.test(state ?? '') && i < POLLS; i++) {
    await ctx.wait();
    state = (await status()).lastAsyncUploadState;
  }
  if (state !== 'SUCCEEDED') throw new Error(`Chrome did not accept the package (${state ?? 'no state'}): ${upload.text.slice(0, 1500)}`);

  const publish = await request(ctx, 'Chrome submission', `${CHROME}/${item}:publish`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!publish.ok) {
    throw new Error(`${refused('Chrome submission', publish).message}\n${version} is uploaded as a draft: submit it in the developer dashboard.`);
  }
  for (const warning of publish.body?.warningInfo?.warnings ?? []) ctx.log(`::warning::Chrome: ${warning.reason}: ${warning.description}`);
  const result = publish.body?.state;
  if (!['PENDING_REVIEW', 'PUBLISHED', 'PUBLISHED_TO_TESTERS', 'STAGED'].includes(result)) {
    throw new Error(`Chrome answered "${result ?? 'nothing'}" to the submission of ${version}. Check the developer dashboard.`);
  }
  return `Chrome has ${version}: ${result}.`;
}

// ---- Microsoft Edge Add-ons ---------------------------------------------------

function edgeSession(ctx) {
  const [product, client, key] = need(ctx.env, ['EDGE_PRODUCT_ID', 'EDGE_CLIENT_ID', 'EDGE_API_KEY']);
  return {
    headers: { Authorization: `ApiKey ${key}`, 'X-ClientID': client },
    submissions: `${EDGE}/v1/products/${product}/submissions`,
  };
}

function edgeRefused(what, res) {
  if (res.status === 401 || res.status === 403) {
    return new Error(
      `Edge refused the keys (HTTP ${res.status}). Edge API keys expire: create a new one in Partner Center > Microsoft Edge > Publish API, ` +
        'save it as EDGE_API_KEY in the extension-stores environment, then run this workflow by hand with publish and edge.',
    );
  }
  return refused(what, res);
}

async function checkEdge(ctx) {
  const { headers, submissions } = edgeSession(ctx);
  // There is no "who am I" call. Asking for an operation that doesn't exist
  // answers 401 to a wrong key and 404 to a good one.
  const res = await request(ctx, 'Edge check', `${submissions}/operations/00000000-0000-0000-0000-000000000000`, { headers });
  if (!res.ok && res.status !== 404) throw edgeRefused('Edge check', res);
  return 'Edge accepts the client ID and API key. The product ID can only be proven by a real upload, so compare it with Partner Center.';
}

/** Starts an upload or a submission and waits for Edge to finish it. */
async function edgeOperation(ctx, what, url, options, headers) {
  const started = await request(ctx, what, url, { method: 'POST', ...options });
  if (started.status !== 202) throw edgeRefused(what, started);
  // Documented as the operation's ID; the last part also covers a full address.
  const id = started.headers.get('location')?.split('/').filter(Boolean).pop();
  if (!id) throw new Error(`${what}: Edge gave no operation ID. Check Partner Center before trying again.`);
  for (let i = 0; i < POLLS; i++) {
    const res = await request(ctx, what, `${url}/operations/${id}`, { headers });
    if (!res.ok) throw edgeRefused(what, res);
    if (res.body?.status === 'Succeeded') return;
    if (res.body?.status !== 'InProgress') {
      const error = new Error(`${what} failed: ${[res.body?.errorCode, res.body?.message, JSON.stringify(res.body?.errors ?? '')].filter(Boolean).join(' ')}`);
      error.code = res.body?.errorCode;
      throw error;
    }
    await ctx.wait();
  }
  throw new Error(`${what}: Edge is still working on it after five minutes. Check Partner Center before trying again.`);
}

async function publishEdge(ctx, zip, version) {
  const { headers, submissions } = edgeSession(ctx);
  await edgeOperation(
    ctx,
    'Edge upload',
    `${submissions}/draft/package`,
    { headers: { ...headers, 'Content-Type': 'application/zip' }, body: zip },
    headers,
  );
  try {
    await edgeOperation(ctx, 'Edge submission', submissions, { headers }, headers);
  } catch (error) {
    if (error.code !== 'InProgressSubmission') throw error;
    throw new Error(
      `Edge is still reviewing a submission. If Partner Center shows that it is ${version}, there is nothing to do. ` +
        `If it is an earlier version, ${version} was not submitted: when the review is finished, run this workflow by hand with publish and edge.`,
    );
  }
  return `Edge has ${version} and will review it.`;
}

// ---- command line -------------------------------------------------------------

const STORES = { chrome: { check: checkChrome, publish: publishChrome }, edge: { check: checkEdge, publish: publishEdge } };

export function run(command, store, { zip, version, env = process.env, fetch = globalThis.fetch, log = console.log, wait: pause = wait } = {}) {
  const action = Object.hasOwn(STORES, store ?? '') && ['check', 'publish'].includes(command) && STORES[store][command];
  if (!action) throw new Error('Usage: publish-extension.mjs raised <commit> | check <chrome|edge> | publish <chrome|edge> <zip>');
  return action({ env, fetch, log, wait: pause }, zip, version);
}

/** Whether a change of manifest version should go to the stores. */
export function wasRaised(before, now) {
  // No manifest before: the extension is new on this branch. Its first version
  // is uploaded by hand, as both stores require.
  return before !== null && compareVersions(now, before) > 0;
}

function manifestVersionAt(commit) {
  if (!/^[0-9a-f]{40}$/.test(commit ?? '')) throw new Error('raised needs the full commit ID to compare with.');
  execFileSync('git', ['cat-file', '-e', `${commit}^{commit}`]); // fails when the commit isn't here
  if (!execFileSync('git', ['ls-tree', commit, '--', MANIFEST], { encoding: 'utf8' }).trim()) return null;
  return JSON.parse(execFileSync('git', ['show', `${commit}:${MANIFEST}`], { encoding: 'utf8' })).version;
}

async function main([command, target, zipPath]) {
  const version = JSON.parse(readFileSync(MANIFEST, 'utf8')).version;
  if (command === 'raised') {
    const before = manifestVersionAt(target);
    const raised = wasRaised(before, version);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `raised=${raised}\n`);
    return `Extension version: ${before ?? 'none'} before, ${version} now. ${raised ? 'Publishing.' : 'Not raised, so nothing is published.'}`;
  }
  if (command === 'publish') {
    // Two merges close together, or an old run started again: only what main has goes,
    // so a version that was taken back is not sent either.
    execFileSync('git', ['fetch', '--quiet', '--depth=1', 'origin', 'main']);
    const current = JSON.parse(execFileSync('git', ['show', `FETCH_HEAD:${MANIFEST}`], { encoding: 'utf8' })).version;
    if (compareVersions(current, version) !== 0) return `main has ${current} now, so ${version} was not sent to ${target}.`;
  }
  return run(command, target, { version, zip: command === 'publish' ? readFileSync(zipPath) : undefined });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const message = await main(process.argv.slice(2));
    console.log(message);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${message}\n\n`);
  } catch (error) {
    // A workflow command ends at the first line break unless it is encoded.
    console.log(process.env.GITHUB_ACTIONS ? `::error::${error.message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}` : error.message);
    process.exitCode = 1;
  }
}
