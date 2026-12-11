import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequestPost } from '../functions/api/staging-entrance.ts';
import { handleStagingEntrance } from '../supabase/functions/staging-entrance/actions.ts';
import { requestStagingCashWalkin } from '../supabase/functions/staging-entrance/walk-in.ts';
import { entranceSigningKey, issueEntrancePass } from '../supabase/functions/staging-entrance-qr/pass.ts';

const origin = 'https://gymforce-staging.pages.dev';
const id = '55555555-5555-4555-8555-555555555555';
const capability = 'A'.repeat(43);
const oldDevice = 'b'.repeat(64);

test('all three entrance actions require a current signed QR before touching their backend', async () => {
  const key = await entranceSigningKey('A'.repeat(43));
  const now = 1_800_000_000_000;
  const current = (await issueEntrancePass(key, now)).pass;
  const expired = (await issueEntrancePass(key, now - 90_000)).pass;
  const calls = [];
  const deps = {
    key, now: () => now,
    register: (...args) => { calls.push(['register', ...args]); return id; },
    checkIn: (device) => { calls.push(['check-in', device]); return { accepted: true, alreadyRecorded: true, privateField: 'hidden' }; },
    verifyWalkin: async () => 'accepted',
    requestWalkin: (cap) => { calls.push(['walk-in', cap]); return { status: 201, body: { success: true } }; },
  };
  const requests = [
    { action: 'register', fullName: 'Synthetic Member', mobile: '09171234567', operationId: id },
    { action: 'check-in' },
    { action: 'walk-in', capability, turnstileToken: 'synthetic' },
  ];
  for (const request of requests) {
    for (const pass of [undefined, expired, current.replace(/\..+/, '.' + 'A'.repeat(43))]) {
      assert.equal((await handleStagingEntrance({ ...request, pass }, oldDevice, null, deps)).status, 403);
    }
  }
  assert.deepEqual(calls, []);
  assert.equal((await handleStagingEntrance({ ...requests[1], pass: current }, null, null, deps)).status, 401);
  assert.equal((await handleStagingEntrance({ ...requests[2], pass: current, paymentMethod: 'gcash' }, null, null, deps)).status, 400);
  const walkin = { ...requests[2], pass: current };
  assert.equal((await handleStagingEntrance({ ...walkin, turnstileToken: '' }, null, null, deps)).status, 400);
  assert.equal((await handleStagingEntrance(walkin, null, null, { ...deps, verifyWalkin: async () => 'denied' })).status, 403);
  assert.equal((await handleStagingEntrance(walkin, null, null, { ...deps, verifyWalkin: async () => 'unavailable' })).status, 503);
  assert.deepEqual(calls, []);
  const replies = await Promise.all(requests.map((request) => handleStagingEntrance({ ...request, pass: current }, oldDevice, null, deps)));
  assert.deepEqual(replies.map((reply) => reply.status), [200, 200, 201]);
  assert.deepEqual(replies[0].body, { reference: id, status: 'awaiting_desk_review' });
  assert.deepEqual(replies[1].body, { accepted: true, alreadyRecorded: true });
  assert.deepEqual(calls.find((entry) => entry[0] === 'register'), ['register', { fullName: 'Synthetic Member', mobile: '+639171234567' }, id]);
  assert.notEqual(calls.find((entry) => entry[0] === 'check-in')[1], oldDevice);
});

test('the same-origin bridge keeps device credentials out of browser JSON and ignores forged device headers', async () => {
  const previous = globalThis.fetch;
  const secret = 'a'.repeat(64);
  let sent;
  const context = (action, options = {}) => ({
    env: { STAGING_ENTRANCE_PROXY_SECRET: secret, STAGING_ENTRANCE_PUBLISHABLE_KEY: 'synthetic' },
    request: new Request(origin + '/api/staging-entrance', {
      method: 'POST',
      headers: { Origin: options.origin ?? origin, 'Content-Type': 'application/json',
        'x-gymforce-linked-device': 'c'.repeat(64),
        ...(options.cookie ? { Cookie: options.cookie } : {}) },
      body: JSON.stringify({ action }),
    }),
  });
  try {
    globalThis.fetch = async (_url, options) => {
      sent = options;
      const { action } = JSON.parse(options.body);
      return action === 'redeem'
        ? Response.json({ linked: true }, { headers: { 'x-gymforce-new-linked-device': oldDevice } })
        : Response.json({ accepted: true });
    };
    const linked = await onRequestPost(context('redeem'));
    assert.deepEqual(await linked.json(), { linked: true });
    assert.equal(linked.headers.has('x-gymforce-new-linked-device'), false);
    const cookie = linked.headers.get('Set-Cookie');
    assert.match(cookie, /__Host-gymforce-staging-phone=.*; Path=\/; Max-Age=15552000; Secure; HttpOnly; SameSite=Strict/);
    assert.equal(sent.headers.get('x-gymforce-entrance-proxy'), secret);
    await onRequestPost(context('check-in'));
    assert.equal(sent.headers.has('x-gymforce-linked-device'), false);
    await onRequestPost(context('check-in', { cookie: cookie.split(';')[0] }));
    assert.equal(sent.headers.get('x-gymforce-linked-device'), oldDevice);
    assert.equal((await onRequestPost(context('check-in', { origin: 'https://example.test' }))).status, 404);
  } finally { globalThis.fetch = previous; }
});

test('the staging cash walk-in binds and executes the same cash-only reservation', async () => {
  const calls = [];
  const response = await requestStagingCashWalkin(capability, async (name, args) => {
    calls.push({ name, args });
    if (name === 'public_walkin_admit') return { error: null, data: { status: 'allowed', ticket: id } };
    if (name === 'public_walkin_bind') return { error: null, data: { status: 'allowed' } };
    return { error: null, data: { classification: 'PROVISIONAL_CREATED',
      request: { id, feePhp: '80.00', currency: 'PHP', paymentMethod: 'cash',
        createdAt: '2026-12-10T01:00:00Z', expiresAt: '2026-12-10T01:15:00Z' } } };
  });
  assert.equal(response.status, 201);
  assert.deepEqual(calls.map(({ name }) => name), ['public_walkin_admit', 'public_walkin_bind', 'public_walkin_execute']);
  assert.deepEqual(calls[1].args, calls[2].args);
  assert.equal(calls[1].args.p_method, 'cash');
});
