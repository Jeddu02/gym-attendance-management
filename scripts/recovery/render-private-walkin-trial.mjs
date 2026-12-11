// Builds a short-lived bundle for an isolated staging preview. No deployment.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const [name, digest, expiry] = process.argv.slice(2);
const expiresAt = Number(expiry);
const remaining = expiresAt - Date.now();
if (!/^private-walkin-trial-[a-f0-9]{10}$/.test(name ?? '') || !/^[a-f0-9]{64}$/.test(digest ?? '')
  || !Number.isSafeInteger(expiresAt) || remaining <= 0 || remaining > 30 * 60 * 1000) {
  throw new Error('Expected a private endpoint name, SHA-256 digest, and expiry within 30 minutes');
}

const root = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n');
const path = 'supabase/functions/public-walkin-recovery/index.ts';
const source = read(path);
const manifest = JSON.parse(read('supabase/recovery/phase61b/source-manifest.json'));
if (createHash('sha256').update(source).digest('hex') !== manifest.files.find((entry) => entry.file === path)?.sha256) {
  throw new Error('Recovery source differs from the reviewed version');
}

const config = source.indexOf('const origin =');
const handler = source.indexOf('Deno.serve(withBrowserCors(origin, async (request: Request) => {');
const guard = 'if (!isolatedBackend || !enabled || !url || !key || limit !== 10)';
if (config < 0 || handler < config || !source.includes(guard) || !source.trimEnd().endsWith('}));')) {
  throw new Error('Unexpected recovery handler structure');
}
const entrypoint = name + '/index.ts';
const imports = source.slice(0, config)
  .replace('import { withBrowserCors } from "../_shared/browser-cors.ts";\n', '');
const code = imports + `
import { privateWalkinOrigin as origin, privateWalkinTrialGate } from "../_shared/private-walkin-trial.ts";

const url = Deno.env.get("SUPABASE_URL");
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const limit = parseWalkinRequestLimit("10");
Deno.serve(privateWalkinTrialGate({
  backend: url,
  proofDigest: "${digest}",
  expiresAt: ${expiresAt},
  turnstileSecret: Deno.env.get("TURNSTILE_SECRET_KEY"),
  handler: async (request: Request) => {` + source.slice(handler + 'Deno.serve(withBrowserCors(origin, async (request: Request) => {'.length)
  .trimEnd().replace(guard, 'if (!url || !key || limit !== 10)').replace(/\}\)\);$/, '}}));') + '\n';

const modules = ['browser-cors', 'pin-enrollment', 'private-walkin-trial', 'turnstile',
  'walkin-ingress', 'walkin-recovery', 'walkin-request'];
process.stdout.write(JSON.stringify({
  project_id: 'yucmfsjvjskefrxfhtbd', name, entrypoint_path: entrypoint, verify_jwt: true,
  files: [{ name: entrypoint, content: code }, ...modules.map((module) => ({
    name: `_shared/${module}.ts`, content: read(`supabase/functions/_shared/${module}.ts`),
  }))],
}));
