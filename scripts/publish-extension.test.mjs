import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { compareVersions, run, wasRaised } from './publish-extension.mjs';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const env = {
  CHROME_EXTENSION_ID: 'ext',
  CHROME_PUBLISHER_ID: 'pub',
  CHROME_SERVICE_ACCOUNT_KEY: JSON.stringify({ client_email: 'bot@example.com', private_key: privateKey }),
  EDGE_PRODUCT_ID: 'product',
  EDGE_CLIENT_ID: 'client',
  EDGE_API_KEY: 'key',
};
const revision = (state, crxVersion) => ({ state, distributionChannels: [{ deployPercentage: 100, crxVersion }] });

/* Answers each request with the next reply listed for it; the last one repeats. */
function store(replies) {
  const calls = [];
  const fetch = async (url, { method = 'GET', headers, body } = {}) => {
    const call = `${method} ${new URL(url).pathname}`;
    calls.push({ call, headers, body });
    const list = { 'POST /token': [[200, { access_token: 't' }]], ...replies }[call];
    if (!list) throw new Error(`unexpected ${call}`);
    const [status, json, responseHeaders] = list.length > 1 ? list.shift() : list[0];
    return new Response(json === undefined ? null : JSON.stringify(json), { status, headers: responseHeaders });
  };
  return { calls, sent: () => calls.map((c) => c.call), options: { env, fetch, zip: Buffer.from('zip'), version: '1.1.0', log: () => {}, wait: async () => {} } };
}

describe('versions', () => {
  it('compares by number', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBe(1);
    expect(compareVersions('1.0', '1.0.0')).toBe(0);
    expect(compareVersions('1.0.1', '1.1')).toBe(-1);
  });
  it('publishes only a raised version, never a new manifest', () => {
    expect(wasRaised('1.0.0', '1.0.1')).toBe(true);
    expect(wasRaised('1.0.1', '1.0.1')).toBe(false);
    expect(wasRaised('1.0.1', '1.0.0')).toBe(false);
    expect(wasRaised(null, '1.0.1')).toBe(false);
  });
});

describe('Chrome', () => {
  const STATUS = 'GET /v2/publishers/pub/items/ext:fetchStatus';
  const UPLOAD = 'POST /upload/v2/publishers/pub/items/ext:upload';
  const PUBLISH = 'POST /v2/publishers/pub/items/ext:publish';
  const live = { publishedItemRevisionStatus: revision('PUBLISHED', '1.0.0') };

  it('uploads, waits for processing and submits', async () => {
    const s = store({
      [STATUS]: [[200, live], [200, { ...live, lastAsyncUploadState: 'IN_PROGRESS' }], [200, { ...live, lastAsyncUploadState: 'SUCCEEDED' }]],
      [UPLOAD]: [[200, { uploadState: 'IN_PROGRESS' }]],
      [PUBLISH]: [[200, { state: 'PENDING_REVIEW' }]],
    });
    expect(await run('publish', 'chrome', s.options)).toBe('Chrome has 1.1.0: PENDING_REVIEW.');
    expect(s.sent()).toEqual(['POST /token', STATUS, UPLOAD, STATUS, STATUS, PUBLISH]);
    expect(s.calls[2].headers.Authorization).toBe('Bearer t');
  });
  it('sends nothing when the version is already live or in review', async () => {
    for (const status of [
      { publishedItemRevisionStatus: revision('PUBLISHED', '1.1.0') },
      { ...live, submittedItemRevisionStatus: revision('PENDING_REVIEW', '1.1.0') },
    ]) {
      const s = store({ [STATUS]: [[200, status]] });
      expect(await run('publish', 'chrome', s.options)).toMatch(/Nothing sent/);
    }
  });
  it('stops while an earlier version is in review', async () => {
    const s = store({ [STATUS]: [[200, { ...live, submittedItemRevisionStatus: revision('PENDING_REVIEW', '1.0.5') }]] });
    await expect(run('publish', 'chrome', s.options)).rejects.toThrow(/1\.0\.5.*1\.1\.0 was not sent/);
    expect(s.sent()).not.toContain(UPLOAD);
  });
  it('does not submit a refused package', async () => {
    for (const reply of [[200, { uploadState: 'FAILED' }], [400, { error: { message: 'version' } }]]) {
      const s = store({ [STATUS]: [[200, live]], [UPLOAD]: [reply] });
      await expect(run('publish', 'chrome', s.options)).rejects.toThrow(/Chrome/);
      expect(s.sent()).not.toContain(PUBLISH);
    }
  });
  it('keeps a badly pasted key out of the error', async () => {
    const s = store({});
    const bad = { ...s.options, env: { ...env, CHROME_SERVICE_ACCOUNT_KEY: 'topsecret' } };
    await expect(run('check', 'chrome', bad)).rejects.toThrow(/^(?!.*topsecret).*not a service account key/);
  });
  it('checks the keys without changing anything', async () => {
    const s = store({ [STATUS]: [[200, live]] });
    expect(await run('check', 'chrome', s.options)).toContain('published: 1.0.0');
    expect(s.sent()).toEqual(['POST /token', STATUS]);
  });
});

describe('Edge', () => {
  const BASE = '/v1/products/product/submissions';
  const UPLOAD = `POST ${BASE}/draft/package`;
  const SUBMIT = `POST ${BASE}`;
  const uploaded = {
    [UPLOAD]: [[202, undefined, { Location: 'op1' }]],
    [`GET ${BASE}/draft/package/operations/op1`]: [[200, { status: 'InProgress' }], [200, { status: 'Succeeded' }]],
  };

  it('uploads, waits and submits', async () => {
    const s = store({ ...uploaded, [SUBMIT]: [[202, undefined, { Location: 'op2' }]], [`GET ${BASE}/operations/op2`]: [[200, { status: 'Succeeded' }]] });
    expect(await run('publish', 'edge', s.options)).toMatch(/Edge has 1\.1\.0/);
    expect(s.calls[0].headers).toMatchObject({ Authorization: 'ApiKey key', 'X-ClientID': 'client', 'Content-Type': 'application/zip' });
  });
  it('says what to do when an earlier version is in review', async () => {
    const failed = { status: 'Failed', errorCode: 'InProgressSubmission', message: 'x' };
    const s = store({ ...uploaded, [SUBMIT]: [[202, undefined, { Location: 'op2' }]], [`GET ${BASE}/operations/op2`]: [[200, failed]] });
    await expect(run('publish', 'edge', s.options)).rejects.toThrow(/still reviewing a submission.*1\.1\.0 was not submitted.*publish and edge/);
  });
  it('asks again when a status check is throttled, but never repeats an upload', async () => {
    const status = `GET ${BASE}/draft/package/operations/op1`;
    const s = store({
      ...uploaded,
      [status]: [[429], [200, { status: 'Succeeded' }]],
      [SUBMIT]: [[202, undefined, { Location: 'op2' }]],
      [`GET ${BASE}/operations/op2`]: [[200, { status: 'Succeeded' }]],
    });
    expect(await run('publish', 'edge', s.options)).toMatch(/Edge has 1\.1\.0/);
    const busy = store({ [UPLOAD]: [[429]] });
    await expect(run('publish', 'edge', busy.options)).rejects.toThrow(/429/);
    expect(busy.sent()).toEqual([UPLOAD]);
  });
  it('does not submit when the upload fails', async () => {
    const s = store({ ...uploaded, [`GET ${BASE}/draft/package/operations/op1`]: [[200, { status: 'Failed', message: 'bad zip' }]] });
    await expect(run('publish', 'edge', s.options)).rejects.toThrow(/bad zip/);
    expect(s.sent()).not.toContain(SUBMIT);
  });
  it('tells an expired key from a good one', async () => {
    const check = `GET ${BASE}/operations/00000000-0000-0000-0000-000000000000`;
    await expect(run('check', 'edge', store({ [check]: [[401]] }).options)).rejects.toThrow(/keys expire/);
    expect(await run('check', 'edge', store({ [check]: [[404]] }).options)).toMatch(/accepts/);
  });
  it('names the missing settings', () => {
    return expect((async () => run('check', 'edge', { ...store({}).options, env: {} }))()).rejects.toThrow(/EDGE_PRODUCT_ID, EDGE_CLIENT_ID, EDGE_API_KEY/);
  });
});
