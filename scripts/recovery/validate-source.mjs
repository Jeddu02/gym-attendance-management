// Offline source hashes and explicitly locked grammar only; never reads environment files.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { verifySourceManifest } from './compare-catalog.mjs';
import { readCanonicalSource, verifyReviewedBytes, verifyReviewedSource } from './source-bytes.mjs';
const require = createRequire(import.meta.url);
try {
  const root = new URL('../../', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('supabase/recovery/source-manifest.json', root), 'utf8'));
  const policy = JSON.parse(readFileSync(new URL('./source-byte-policy.json', import.meta.url), 'utf8'));
  const stagingReview = JSON.parse(readFileSync(new URL('supabase/recovery/staging-usability/source-manifest.json', root), 'utf8'));
  const replacedRuntime = [
    'supabase/functions/_shared/member-checkin.ts',
    'supabase/functions/_shared/pin-recovery.ts',
    'supabase/functions/member-checkin/index.ts',
    'supabase/functions/public-walkin-request/index.ts',
  ];
  const expectedStagingFiles = [...replacedRuntime, 'supabase/functions/_shared/turnstile.ts',
    'supabase/recovery/staging-usability/001-member-feedback.sql', 'scripts/recovery/render-walkin-install-review.mjs'].sort();
  if (JSON.stringify(stagingReview.files.map(row => row.file).sort()) !== JSON.stringify(expectedStagingFiles)) {
    throw new Error('Unexpected staging review inventory');
  }
  for (const row of stagingReview.files) {
    if (createHash('sha256').update(readCanonicalSource(row.file)).digest('hex') !== row.sha256) {
      throw new Error('Staging review source drift');
    }
  }
  let gitBlobChecks = verifySourceManifest(manifest.migrations).gitBlobChecks;
  for (const [key, count] of [['edgeEntrypoints', 21], ['sharedRuntime', 17]]) {
    const rows = manifest[key];
    if (!Array.isArray(rows) || rows.length !== count || new Set(rows.map(x => x.file)).size !== count) throw new Error('Incomplete runtime manifest');
    for (const row of rows) {
      if (!/^supabase\/functions\/(?:[a-z-]+\/index|_shared\/[a-z-]+)\.ts$/.test(row.file)) throw new Error('Invalid runtime path');
      if (replacedRuntime.includes(row.file)) {
        const original = execFileSync('git', ['show', `${policy.reviewedCommit}:${row.file}`], { cwd: root });
        verifyReviewedBytes(original, row.sha256, policy.legacyCRLF[row.file], original);
        continue;
      }
      if (verifyReviewedSource(row.file, row.sha256).gitBlobChecked) gitBlobChecks++;
    }
  }
  const entries = readdirSync(new URL('supabase/functions/', root), { withFileTypes: true })
    .filter(x => x.isDirectory() && x.name !== '_shared').map(x => `supabase/functions/${x.name}/index.ts`).sort();
  const additive = JSON.parse(readFileSync(new URL('supabase/recovery/phase61/source-manifest.json',root),'utf8'));
  const approvedAdditions=['supabase/functions/public-walkin-recovery/index.ts','supabase/functions/_shared/walkin-recovery.ts','src/lib/walkin-recovery-store.ts','supabase/recovery/phase61/001-public-walkin-recovery.sql'];
  if(additive.canonical!=='UTF-8 LF' || JSON.stringify(additive.files.map(row=>row.file).sort())!==JSON.stringify([...approvedAdditions].sort()))throw new Error('Additive inventory drift');
  for(const row of additive.files){
    const text=(row.file==='supabase/functions/public-walkin-recovery/index.ts'
      ?execFileSync('git',['show','01ceeab403e5689c0de0688893cdfba3e05f9c65:'+row.file],{cwd:root}).toString()
      :readFileSync(new URL(row.file,root),'utf8')).replaceAll('\r\n','\n');
    if(createHash('sha256').update(text).digest('hex')!==row.sha256)throw new Error('Additive source drift');
  }
  const ingress=JSON.parse(readFileSync(new URL('supabase/recovery/phase61b/source-manifest.json',root),'utf8'));
  const ingressFiles=['supabase/functions/public-walkin-recovery/index.ts','supabase/functions/_shared/walkin-ingress.ts','supabase/recovery/phase61b/002-public-ingress.sql'];
  if(ingress.canonical!=='UTF-8 LF'||JSON.stringify(ingress.files.map(r=>r.file).sort())!==JSON.stringify(ingressFiles.sort()))throw new Error('Ingress inventory drift');
  for(const row of ingress.files)if(createHash('sha256').update(readFileSync(new URL(row.file,root),'utf8').replaceAll('\r\n','\n')).digest('hex')!==row.sha256)throw new Error('Ingress source drift');
  if (JSON.stringify(entries) !== JSON.stringify([...manifest.edgeEntrypoints.map(x => x.file),'supabase/functions/public-walkin-recovery/index.ts'].sort())) throw new Error('Endpoint directory drift');
  for (const major of [17, 18]) {
    const parser = require('./parser.cjs')(major);
    await parser.loadModule();
    let statements = 0;
    for (const migration of manifest.migrations) {
      statements += parser.parseSync(readFileSync(new URL('supabase/migrations/' + migration.file, root), 'utf8').replace(/^\uFEFF/, '')).stmts.length;
    }
    for (const file of ['01-explicit-routine-acls.sql', '02-postgres-future-routine-defaults.sql']) {
      parser.parseSync(readFileSync(new URL('supabase/recovery/proposals/' + file, root), 'utf8'));
    }
    parser.parseSync(readFileSync(new URL('supabase/recovery/phase61/001-public-walkin-recovery.sql',root),'utf8'));
    parser.parseSync(readFileSync(new URL('supabase/recovery/phase61b/002-public-ingress.sql',root),'utf8'));
    parser.parseSync(readFileSync(new URL('supabase/recovery/staging-usability/001-member-feedback.sql', root), 'utf8'));
    for (const phase of ['phase61', 'phase61b']) {
      parser.parseSync(execFileSync(process.execPath, ['scripts/recovery/render-walkin-install-review.mjs', phase], { cwd: root }).toString());
    }
    console.log(`PASS PG${major} grammar: 37 migration files, ${statements} top-level statements, two proposals. Bodies require runtime tests.`);
  }
  console.log('PASS: separate Phase 6.1 LF-canonical additive fingerprints and PG17/18 grammar; original manifests unchanged.');
  console.log(`PASS reviewed SHA-256: 37 migrations, 21 entrypoints, 17 shared runtime modules; ${gitBlobChecks}/75 current HEAD blobs checked. Historical runtime and staged successors validated against their own pinned hashes.`);
} catch { console.error('HOLD: local source/hash/grammar validation failed; no SQL executed.'); process.exitCode = 2; }
