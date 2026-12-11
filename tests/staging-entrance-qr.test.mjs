import assert from 'node:assert/strict';
import test from 'node:test';
import { entranceSigningKey, issueEntrancePass, verifyEntrancePass } from '../supabase/functions/staging-entrance-qr/pass.ts';

test('entrance passes are signed, rotate, expire and fail closed on an unexpected key', async () => {
  const key = await entranceSigningKey('A'.repeat(43));
  const other = await entranceSigningKey('B'.repeat(42) + 'A');
  assert.equal(await entranceSigningKey('short'), null);
  const now = 1_800_000_000_000;
  const first = await issueEntrancePass(key, now);
  const next = await issueEntrancePass(key, first.refreshAt);
  assert.notEqual(first.pass, next.pass);
  assert.equal(await verifyEntrancePass(key, first.pass, now - 1), false);
  assert.equal(await verifyEntrancePass(key, first.pass, now), true);
  assert.equal(await verifyEntrancePass(key, first.pass, first.refreshAt), true);
  assert.equal(await verifyEntrancePass(key, first.pass, first.expiresAt), false);
  assert.equal(await verifyEntrancePass(other, first.pass, now), false);
  assert.equal(await verifyEntrancePass(key, first.pass.replace(/\d+/, '000'), now), false);
  assert.equal(await verifyEntrancePass(key, first.pass.replace(/\..+/, '.' + 'A'.repeat(43)), now), false);
  assert.equal(await verifyEntrancePass(key, next.pass, first.refreshAt), true);
});

test('the rotating QR handler issues only for a verified staging Owner', async () => {
  const { readFile } = await import('node:fs/promises');
  const { stripTypeScriptTypes } = await import('node:module');
  const file = new URL('../supabase/functions/staging-entrance-qr/index.ts', import.meta.url);
  const source = stripTypeScriptTypes(await readFile(file, 'utf8'))
    .replace(/from\s+(["'])([^"']+)\1/g, (_, _quote, path) => 'from ' + JSON.stringify(new URL(path, file).href));
  const origin = 'https://gymforce-staging.pages.dev';
  const backend = 'https://yucmfsjvjskefrxfhtbd.supabase.co';
  const previousDeno = globalThis.Deno;
  const previousFetch = globalThis.fetch;
  let handler;
  let activeOwner = false;
  let checks = 0;
  const load = async (url) => {
    globalThis.Deno = {
      env: { get: (name) => ({
        APP_ORIGIN: origin,
        SUPABASE_URL: url,
        SUPABASE_ANON_KEY: 'synthetic-public-key',
        STAGING_ENTRANCE_QR_SIGNING_KEY: 'A'.repeat(43),
      })[name] },
      serve: (callback) => { handler = callback; },
    };
    await import('data:text/javascript;base64,' + Buffer.from(source + '\n// ' + url).toString('base64'));
    return handler;
  };
  const request = (body, authorization, sourceOrigin = origin) => new Request(origin, {
    method: 'POST',
    headers: { Origin: sourceOrigin, 'Content-Type': 'application/json', ...(authorization && { Authorization: authorization }) },
    body: JSON.stringify(body),
  });
  try {
    globalThis.fetch = async (url, options) => {
      checks++;
      assert.equal(url, backend + '/functions/v1/owner-status');
      assert.equal(options.headers.Authorization, 'Bearer synthetic-user');
      return Response.json({ authenticated: true, authorizationReady: true, isActiveOwner: activeOwner });
    };
    const run = await load(backend);
    const issue = { action: 'issue' };
    assert.equal((await run(request(issue))).status, 403);
    assert.equal((await run(request(issue, 'Bearer synthetic-user', 'https://example.test'))).status, 403);
    assert.equal(checks, 0);
    assert.equal((await run(request(issue, 'Bearer synthetic-user'))).status, 403);
    activeOwner = true;
    const response = await run(request(issue, 'Bearer synthetic-user'));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const { pass } = await response.json();
    assert.deepEqual(await (await run(request({ action: 'verify', pass }))).json(), { accepted: true });
    assert.deepEqual(await (await run(request({ action: 'verify', pass: 'invalid' }))).json(), { accepted: false });
    assert.equal(checks, 2);
    const nonStaging = await load('https://example.test');
    assert.equal((await nonStaging(request(issue, 'Bearer synthetic-user'))).status, 503);
    assert.equal(checks, 2);
  } finally {
    if (previousDeno === undefined) delete globalThis.Deno;
    else globalThis.Deno = previousDeno;
    globalThis.fetch = previousFetch;
  }
});
