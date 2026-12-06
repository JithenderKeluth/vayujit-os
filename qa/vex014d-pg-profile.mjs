// Preparation is non-database. Runtime reuses the signed HANDOFF fixture lifecycle.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { buildPersistedBootstrap } from './persisted-handoff-profile.mjs';
export const INSTANCE = '389b97d2-a4cd-4d9b-972e-6bb2bf5785eb';
export const PURPOSE = 'VEX014D_PG';
export const OS_KEYS = [
  'SystemRoot',
  'TEMP',
  'TMP',
  'PATH',
  'LOCALAPPDATA',
  'PROGRAMFILES',
  'PROGRAMFILES(X86)',
  'USERPROFILE',
  'APPDATA',
];
export const browserOptions = (width) => ({
  viewport: { width, height: width === 390 ? 844 : 1000 },
  isMobile: width === 390,
  hasTouch: width === 390,
  serviceWorkers: 'block',
});
export const validReference = (v) =>
  typeof v === 'string' &&
  /^owner-message:vex014d-[A-Za-z0-9_-]{4,60}$/.test(v) &&
  !/REPLACE|PENDING|MISSING/i.test(v);
export function exactFolder(value, kind = 'postgres') {
  const folder = path.resolve(value || ''),
    token = path.basename(folder);
  if (!/^[a-f0-9]{16}$/.test(token) || folder !== path.resolve(`tmp/qa-vex014d-pg-${kind}`, token))
    throw Error('EXACT_D_FOLDER_REQUIRED');
  return { folder, token };
}
export const SOURCES = [
  'qa/vex014d-pg-profile.mjs',
  'qa/vex014d-pg-browser.mjs',
  'qa/vex014d-pg-preflight.mjs',
  'qa/vex014d-pg-controller.mjs',
  'qa/vex014d-pg-probe.mjs',
  'qa/vex014d-pg-resources.mjs',
  'qa/fixture_server.py',
  'qa/network_guard.py',
  'qa/postgres_instance.py',
  'qa/persisted-handoff-profile.mjs',
  'apps/api/vayujit_api/intelligence/economic_quote_linkage.py',
  'apps/api/vayujit_api/intelligence/economic_schemas.py',
  'apps/api/vayujit_api/intelligence/economic_service.py',
  'apps/api/vayujit_api/intelligence/economic_calculation_service.py',
  'apps/api/vayujit_api/intelligence/economic_router.py',
  'apps/api/vayujit_api/intelligence/sourcing_comparison_service.py',
  'apps/api/vayujit_api/intelligence/sourcing_service.py',
  'apps/api/vayujit_api/intelligence/sourcing_schemas.py',
  'apps/api/vayujit_api/intelligence/sourcing_comparison_models.py',
  'apps/api/vayujit_api/intelligence/quote_commercial_terms.py',
  'apps/api/vayujit_api/intelligence/recorded_quote_normalization.py',
  'apps/api/vayujit_api/intelligence/economic_models.py',
  'apps/api/vayujit_api/intelligence/economic_calculation_models.py',
  'apps/web/src/app/intelligence/recorded-quote-input.component.ts',
  'apps/web/src/app/intelligence/sourcing-economics-workspace.component.ts',
  'apps/api/alembic/versions/20261208_0151_sourcing_quote_comparisons.py',
];
export async function sourceHashes() {
  return Object.fromEntries(
    await Promise.all(
      SOURCES.map(async (f) => [
        f,
        crypto
          .createHash('sha256')
          .update(await fs.readFile(f))
          .digest('hex'),
      ]),
    ),
  );
}
export async function buildHashes() {
  const root = path.resolve('tmp/qa-vex014d-build/browser');
  const files = (await fs.readdir(root)).filter((x) => /\.(html|js|css)$/.test(x)).sort();
  if (!files.includes('index.html')) throw Error('LOCAL_BUILD_REQUIRED');
  return Object.fromEntries(
    await Promise.all(
      files.map(async (f) => [
        f,
        crypto
          .createHash('sha256')
          .update(await fs.readFile(path.join(root, f)))
          .digest('hex'),
      ]),
    ),
  );
}
export function validateProof(p, reference, sources, build, now = Date.now()) {
  if (
    !validReference(reference) ||
    p?.status !== 'PASS' ||
    p.approval_reference !== reference ||
    p.scope !== 'PYTHON_NODE_CHROME_NO_APPLICATION_OR_DATABASE' ||
    !Number.isFinite(Date.parse(p.created_at)) ||
    now - Date.parse(p.created_at) < 0 ||
    now - Date.parse(p.created_at) > 3600000 ||
    JSON.stringify(p.source_hashes) !== JSON.stringify(sources) ||
    JSON.stringify(p.build_hashes) !== JSON.stringify(build) ||
    p.contexts?.length !== 2 ||
    !p.contexts.every(
      (x, i) =>
        x.status === 'PASS' &&
        x.width === [1440, 390][i] &&
        x.keyboard_focus === true &&
        JSON.stringify(x.viewport) === JSON.stringify(browserOptions(x.width).viewport) &&
        x.isMobile === browserOptions(x.width).isMobile &&
        x.hasTouch === browserOptions(x.width).hasTouch &&
        (x.width !== 390 || x.observed_touch === true),
    ) ||
    p.cleanup?.web_endpoint_absent !== true ||
    p.application_requests !== 0
  )
    throw Error('FRESH_MATCHING_D_PREFLIGHT_REQUIRED');
}
export function scaledTotal(unit, quantity) {
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(unit);
  if (!match || !Number.isSafeInteger(quantity) || quantity < 1)
    throw Error('EXACT_DECIMAL_CASE_REQUIRED');
  const value =
    (BigInt(match[1]) * 100000000n + BigInt((match[2] || '').padEnd(8, '0'))) * BigInt(quantity);
  return `${value / 100000000n}.${String(value % 100000000n).padStart(8, '0')}`;
}
// API create returns { context }; callers unwrap once, then use the actual row version.
export function contextVersion(context) {
  if (
    !context ||
    !/^[a-f0-9-]{36}$/.test(context.id || '') ||
    !Number.isInteger(context.version) ||
    context.version < 1
  )
    throw Error('EXACT_SAVED_CONTEXT_VERSION_REQUIRED');
  return context.version;
}
// No new lifecycle engine or unguarded fallback: assertion precedes fixture_server.run.
export function bootstrap() {
  return buildPersistedBootstrap('HANDOFF').replace(
    'assert guard is not None',
    `assert guard is not None\n    assert guard.manifest['instance_id']=='${INSTANCE}'\n    assert os.environ.get('QA_VEX014D_APPROVAL_REFERENCE','').startswith('owner-message:vex014d-')\n    assert guard.url.port == 55432`,
  );
}
export function allowedRequest(method, p) {
  if (method === 'GET') return /^\/api\/v1\//.test(p);
  if (method === 'PATCH')
    return /^\/api\/v1\/intelligence\/sourcing-economics\/contexts\/[a-f0-9-]{36}$/.test(p);
  return (
    method === 'POST' &&
    ([
      '/api/v1/auth/setup-owner',
      '/api/v1/auth/login',
      '/api/v1/auth/logout',
      '/api/v1/brands',
      '/api/v1/products',
      '/api/v1/intelligence/product-opportunities',
      '/api/v1/intelligence/suppliers/manual',
      '/api/v1/intelligence/suppliers/research',
      '/api/v1/intelligence/sourcing/requirements',
      '/api/v1/intelligence/sourcing/rfqs',
      '/api/v1/intelligence/sourcing/quotes',
      '/api/v1/intelligence/sourcing-economics/contexts',
      '/api/v1/intelligence/sourcing-economics/quotes',
      '/api/v1/intelligence/sourcing-economics/snapshots',
    ].includes(p) ||
      /^\/api\/v1\/intelligence\/sourcing\/rfqs\/[a-f0-9-]{36}\/comparisons$/.test(p) ||
      /^\/api\/v1\/intelligence\/sourcing-economics\/snapshots\/[a-f0-9-]{36}\/calculate$/.test(p))
  );
}
// The SAME invocation is used by launch preflight and the real browser replay.
export const browserLauncher = String.raw`
import os,sys,subprocess,json
keys=${JSON.stringify(OS_KEYS)}
keys+=['QA_VEX014D_BROWSER_EMAIL','QA_VEX014D_BROWSER_PASSWORD']
env={key:os.environ[key] for key in keys if key in os.environ}
try:
    result=subprocess.run([sys.argv[1],'qa/vex014d-pg-browser.mjs',*sys.argv[2:]],env=env,capture_output=True,text=True,timeout=420)
    print(json.dumps({'exit_code':result.returncode,'raw_output_persisted':False}))
    sys.exit(result.returncode)
except Exception as error:
    print(json.dumps({'safe_code':'D_BROWSER_CHILD_FAILED','exception_type':type(error).__name__,'raw_output_persisted':False}))
    sys.exit(1)
`;
