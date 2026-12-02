import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { capabilityDigest, parseRecoveryInput } from '../supabase/functions/_shared/walkin-recovery.ts';
import { checkBrowserSource, checkReviewedRecoveryStorage } from '../scripts/check-source-security.mjs';
const origin='https://gym.example.test', capability='A'.repeat(43);
let generation=0;
async function handler(env) {
  let callback; globalThis.Deno={env:{get:key=>env[key]},serve:value=>{callback=value;}};
  const file=new URL('../supabase/functions/public-walkin-recovery/index.ts',import.meta.url);
  const code=stripTypeScriptTypes(await readFile(file,'utf8')).replace(/from\s+(["'])([^"']+)\1/g,(_m,_q,s)=>`from ${JSON.stringify(s.startsWith('npm:')?import.meta.resolve('@supabase/supabase-js'):new URL(s,file).href)}`);
  await import(`data:text/javascript;base64,${Buffer.from(code+`\n//${generation++}`).toString('base64')}`);
  return callback;
}
const request=(body,method='POST',requestOrigin=origin)=>new Request('https://edge.example.test',{method,headers:{Origin:requestOrigin,'Content-Type':'application/json'},...(method==='OPTIONS'?{}:{body:JSON.stringify(body)})});
test('real recovery handler preserves preflight, exact origin, config and local-only boundary',async()=>{
  const old=globalThis.Deno;
  try {
    const run=await handler({APP_ORIGIN:origin});
    assert.equal((await run(request({},'OPTIONS'))).status,204);
    const denied=await run(request({},'OPTIONS','https://evil.example.test'));
    assert.equal(denied.status,403); assert.equal(denied.headers.has('Access-Control-Allow-Origin'),false);
    assert.equal((await run(request({}))).status,503);
    const hosted=await handler({APP_ORIGIN:origin,SUPABASE_URL:'https://backend.example.test',SUPABASE_SERVICE_ROLE_KEY:'synthetic',PUBLIC_WALKIN_ENABLED:'true',WALKIN_REQUEST_LIMIT_PER_MINUTE:'10'});
    assert.equal((await hosted(request({action:'lookup',capability}))).status,503);
  } finally {globalThis.Deno=old;}
});
test('real recovery handler hashes capability and allowlists RPC outcomes without retry',async()=>{
  const oldDeno=globalThis.Deno, oldFetch=globalThis.fetch; let calls=0, result;
  const snapshot={id:'91000000-0000-4000-8000-000000000001',feePhp:'125.00',currency:'PHP',paymentMethod:'cash',createdAt:'2026-11-19T00:00:00Z',expiresAt:'2026-11-19T00:15:00Z'};
  globalThis.fetch=async(input,init)=>{
    const url=new URL(typeof input==='string'?input:input.url??input.href);
    assert.equal(url.origin,'http://127.0.0.1:54321');
    if(url.pathname.endsWith('/public_walkin_admit'))return Response.json({status:'allowed',ticket:'61000000-0000-4000-8000-000000000001'});
    if(url.pathname.endsWith('/public_walkin_finish'))return Response.json(null);
    const args=JSON.parse(init.body);assert.equal(args.p_digest,await capabilityDigest(capability));
    if(url.pathname.endsWith('/public_walkin_bind'))return Response.json({status:'allowed'});
    assert.ok(url.pathname.endsWith('/public_walkin_execute'));calls++;
    assert.equal(JSON.stringify(args).includes(capability),false);
    return Response.json(result);
  };
  try {
    const run=await handler({APP_ORIGIN:origin,SUPABASE_URL:'http://127.0.0.1:54321',SUPABASE_SERVICE_ROLE_KEY:'synthetic',PUBLIC_WALKIN_ENABLED:'true',WALKIN_REQUEST_LIMIT_PER_MINUTE:'10'});
    for(const [classification,status]of [['PROVISIONAL_CREATED',201],['PROVISIONAL_RECOVERED',200],['OPERATION_CONFLICT',409],['RECOVERY_CLOSED',410],['NO_RECOVERABLE_OUTCOME',404]]) {
      result={classification,request:{...snapshot,receiptId:'private-marker'},secret:'private-marker'};
      const response=await run(request({action:'create',capability,paymentMethod:'cash'}));
      assert.equal(response.status,status);assert.equal(response.headers.get('Cache-Control'),'no-store');
      assert.equal((await response.text()).includes('private-marker'),false);
    }
    for(result of [null,{},[],{classification:'PROVISIONAL_CREATED',request:{}}])assert.equal((await run(request({action:'create',capability,paymentMethod:'cash'}))).status,503);
    assert.equal(calls,9,'No automatic transport retry');
    assert.equal((await run(request({action:'lookup',capability,requestId:snapshot.id}))).status,400);
    for(const body of ['{','x'.repeat(3000)]) {
      const invalid=new Request('https://edge.example.test',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body});
      assert.equal((await run(invalid)).status,400);
    }
    assert.equal(calls,9);
  } finally {globalThis.Deno=oldDeno;globalThis.fetch=oldFetch;}
});
test('recovery canonical input rejects noncanonical trailing bits',()=>{
  assert.equal(parseRecoveryInput({action:'lookup',capability:'A'.repeat(42)+'B'}),null);
});
test('real ingress handler admits malformed attempts before parsing and refuses quota/store failures without business dispatch',async()=>{
 const oldDeno=globalThis.Deno,oldFetch=globalThis.fetch;const seen=[];
 let admission={status:'denied'},binding={status:'allowed'};
 globalThis.fetch=async(input)=>{
  const path=new URL(typeof input==='string'?input:input.url??input.href).pathname.split('/').at(-1);seen.push(path);
  if(path==='public_walkin_admit')return Response.json(admission);
  if(path==='public_walkin_bind')return Response.json(binding);
  if(path==='public_walkin_finish')return Response.json(null);
  throw Error('Unexpected business dispatch');
 };
 try{
  const run=await handler({APP_ORIGIN:origin,SUPABASE_URL:'http://127.0.0.1:54321',SUPABASE_SERVICE_ROLE_KEY:'synthetic',PUBLIC_WALKIN_ENABLED:'true',WALKIN_REQUEST_LIMIT_PER_MINUTE:'10'});
  const malformed=()=>new Request('https://edge.example.test',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{'});
  const denied=await run(malformed());assert.equal(denied.status,429);assert.equal(denied.headers.get('Retry-After'),'5');assert.deepEqual(seen,['public_walkin_admit']);
  admission={status:'allowed',ticket:'61000000-0000-4000-8000-000000000001'};seen.length=0;
  assert.equal((await run(malformed())).status,400);assert.deepEqual(seen,['public_walkin_admit','public_walkin_finish']);
  for(const headers of [{'Content-Length':'2049'},{'Content-Encoding':'gzip'},{'Content-Type':'text/plain'}]) {
   seen.length=0;let cancelled=0;
   const body=new ReadableStream({cancel(){cancelled++;return Promise.reject(new Error('synthetic cleanup failure'));}});
   const invalid=new Request('https://edge.example.test',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body,duplex:'half'});
   assert.equal((await run(invalid)).status,400);assert.equal(cancelled,1);
   assert.deepEqual(seen,['public_walkin_admit','public_walkin_finish']);
  }
  seen.length=0;binding={status:'denied'};
  assert.equal((await run(request({action:'lookup',capability}))).status,429);
  assert.deepEqual(seen,['public_walkin_admit','public_walkin_bind','public_walkin_finish']);
  seen.length=0;admission={status:'allowed',ticket:'invalid'};
  assert.equal((await run(request({action:'lookup',capability}))).status,503);assert.deepEqual(seen,['public_walkin_admit']);
 }finally{globalThis.Deno=oldDeno;globalThis.fetch=oldFetch;}
});
test('capability digest matches independently derived domain-separated bytes',async()=>{
  const expected=createHash('sha256').update(Buffer.concat([Buffer.from('gymforce:walkin-recovery:v1\0'),Buffer.alloc(32)])).digest('hex');
  assert.equal(await capabilityDigest(capability),'\\x'+expected);
});
test('B1 source exception is hash-scoped and does not permit arbitrary persistence',async()=>{
  const manifest=JSON.parse(await readFile(new URL('../supabase/recovery/phase61/source-manifest.json',import.meta.url),'utf8'));
  const expected=manifest.files.find(row=>row.file==='src/lib/walkin-recovery-store.ts').sha256;
  const text=await readFile(new URL('../src/lib/walkin-recovery-store.ts',import.meta.url),'utf8');
  assert.ok(checkBrowserSource(text).includes('browser-persistence-requires-review'));
  assert.deepEqual(checkReviewedRecoveryStorage(text,expected),[]);
  assert.deepEqual(checkReviewedRecoveryStorage(text.replaceAll('\n','\r\n'),expected),[]);
  assert.ok(checkReviewedRecoveryStorage(text+'\nlocalStorage.setItem("member",input)',expected).includes('browser-recovery-storage-fingerprint'));
});

test('private trial bundle requires the staging origin, tester proof and walk-in challenge before admission', async () => {
  const { execFileSync } = await import('node:child_process');
  const privateOrigin = 'https://private-walkin-trial.gymforce-staging.pages.dev';
  const backend = 'https://yucmfsjvjskefrxfhtbd.supabase.co';
  const proof = 'a'.repeat(64);
  const digest = createHash('sha256').update(proof).digest('hex');
  const oldDeno = globalThis.Deno, oldFetch = globalThis.fetch;
  const seen = [];
  let result;
  let admissionDelay = 0;
  let url = backend;
  const render = (expiry) => JSON.parse(execFileSync(process.execPath, [
    'scripts/recovery/render-private-walkin-trial.mjs', 'private-walkin-trial-0123456789', digest, expiry,
  ], { encoding: 'utf8' }));
  const load = async (expiry) => {
    const bundle = render(expiry);
    assert.equal(bundle.verify_jwt, true);
    const code = stripTypeScriptTypes(bundle.files[0].content)
      .replace(/from\s+(["'])([^"']+)\1/g, (_match, _quote, specifier) => {
        const target = specifier.startsWith('npm:') ? import.meta.resolve('@supabase/supabase-js')
          : new URL('../supabase/functions/' + specifier.slice(3), import.meta.url).href;
        return 'from ' + JSON.stringify(target);
      });
    let handler;
    globalThis.Deno = { env: { get: (key) => ({ SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: 'synthetic', TURNSTILE_SECRET_KEY: 'synthetic' })[key] },
      serve: (callback) => { handler = callback; } };
    await import('data:text/javascript;base64,' + Buffer.from(code + '\n//' + generation++).toString('base64'));
    return handler;
  };
  globalThis.fetch = async (input, init) => {
    const target = new URL(typeof input === 'string' ? input : input.url ?? input.href);
    if (target.hostname === 'challenges.cloudflare.com') {
      seen.push('turnstile');
      assert.equal(new URLSearchParams(init.body).get('response'), 'test-challenge');
      return Response.json(result);
    }
    assert.equal(target.origin, backend);
    if (target.pathname.endsWith('/public_walkin_observe')) {
      seen.push('observe');
      return new Response(null, { status: 204 });
    }
    assert.ok(target.pathname.endsWith('/public_walkin_admit'));
    seen.push('admit');
    if (admissionDelay) await delay(admissionDelay, undefined, { signal: init.signal });
    return Response.json({ status: 'denied' });
  };
  const send = (headers = {}, method = 'POST') => new Request(privateOrigin, {
    method, headers: { Origin: privateOrigin, 'Content-Type': 'application/json',
      'x-gymforce-trial-proof': proof, 'x-gymforce-turnstile': 'test-challenge', ...headers },
    ...(method === 'POST' ? { body: JSON.stringify({ action: 'lookup', capability }) } : {}),
  });
  try {
    const run = await load(Date.now() + 60_000);
    const preflight = await run(send({}, 'OPTIONS'));
    assert.equal(preflight.status, 204);
    assert.match(preflight.headers.get('Access-Control-Allow-Headers'), /x-gymforce-turnstile/);
    assert.equal((await run(send({ Origin: 'https://gymforce-staging.pages.dev' }))).status, 403);
    assert.equal((await run(send({ 'x-gymforce-trial-proof': 'b'.repeat(64) }))).status, 404);
    assert.equal((await run(send({ 'x-gymforce-turnstile': '' }))).status, 403);
    assert.deepEqual(seen, []);

    for (const [hostname, action] of [[new URL(privateOrigin).hostname, 'member_checkin'],
      ['gymforce-staging.pages.dev', 'walkin_request']]) {
      result = { success: true, hostname, action };
      assert.equal((await run(send())).status, 403);
    }
    assert.deepEqual(seen, ['turnstile', 'turnstile']);
    result = { success: true, hostname: new URL(privateOrigin).hostname, action: 'walkin_request' };
    assert.equal((await run(send())).status, 429);
    assert.deepEqual(seen, ['turnstile', 'turnstile', 'turnstile', 'admit']);
    url = 'https://unrelated.example.test';
    assert.equal((await (await load(Date.now() + 60_000))(send())).status, 404);
    assert.equal(seen.length, 4);
    seen.length = 0;
    admissionDelay = 1250;
    assert.equal((await run(send())).status, 429, 'A delayed gateway response preserves the admission decision');
    assert.deepEqual(seen, ['turnstile', 'admit']);
    seen.length = 0;
    admissionDelay = 3000;
    assert.equal((await run(send())).status, 503, 'A stalled admission still fails closed');
    assert.deepEqual(seen, ['turnstile', 'admit', 'observe'], 'No automatic admission retry or business dispatch');
  } finally { globalThis.Deno = oldDeno; globalThis.fetch = oldFetch; }
});
