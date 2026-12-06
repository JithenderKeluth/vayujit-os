import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { buildPersistedProbe } from '../persisted-handoff-profile.mjs';
import {
  INSTANCE,
  PURPOSE,
  OS_KEYS,
  browserOptions,
  validReference,
  exactFolder,
  validateProof,
  scaledTotal,
  bootstrap,
  browserLauncher,
  allowedRequest,
  contextVersion,
} from '../vex014d-pg-profile.mjs';
test('new reference rejects old C grants and placeholders; a value is never itself authority', () => {
  for (const x of [
    null,
    'owner-message:20261120-durable-comparison-retry',
    'owner-message:vex014d-PENDING',
    'owner-message:vex014d-x',
  ])
    assert.equal(validReference(x), false);
  assert.equal(validReference('owner-message:vex014d-new-grant'), true);
});
test('exact scope refuses permanent, legacy and path traversal targets', () => {
  assert.equal(
    exactFolder('tmp/qa-vex014d-pg-postgres/0123456789abcdef').token,
    '0123456789abcdef',
  );
  for (const x of [
    'tmp/qa-vex014c-postgres/0123456789abcdef',
    'tmp/qa-vex014d-pg-postgres/vayujit',
    'tmp/qa-vex014d-pg-postgres/../../0123456789abcdef',
  ])
    assert.throws(() => exactFolder(x));
});
test('desktop/mobile use same options and mobile requires positive touch; hybrid desktop not forbidden', () => {
  assert.deepEqual(browserOptions(1440).viewport, { width: 1440, height: 1000 });
  assert.equal(browserOptions(390).isMobile, true);
  assert.equal(browserOptions(390).hasTouch, true);
  assert.equal(browserOptions(1440).serviceWorkers, 'block');
});
test('independent Decimal oracle never uses floating point money', () => {
  assert.equal(scaledTotal('9.25000001', 100), '925.00000100');
  assert.equal(scaledTotal('14.0001', 100), '1400.01000000');
  assert.equal(scaledTotal('15.0001', 100), '1500.01000000');
  assert.equal(scaledTotal('0', 100), '0.00000000');
  for (const x of ['UNKNOWN', '-1', '1.000000001', '1e3']) assert.throws(() => scaledTotal(x, 100));
});
test('created context is unwrapped exactly once and its authoritative version is required', () => {
  const response = { context: { id: '00000000-0000-4000-8000-000000000001', version: 7 } };
  assert.equal(contextVersion(response.context), 7);
  for (const invalid of [
    response,
    undefined,
    { id: response.context.id },
    { id: response.context.id, version: 0 },
    { id: response.context.id, version: '7' },
  ])
    assert.throws(() => contextVersion(invalid));
});
test('replay chooses only the exact supplier current eligible row, without changing stored history', async () => {
  const s = await fs.readFile('qa/vex014d-pg-browser.mjs', 'utf8');
  assert.equal(
    (s.match(/supplier_id === graph\.supplier && [rx]\.current && [rx]\.eligible/g) || []).length,
    4,
  );
  assert.ok(s.includes('contextVersion(changed)'));
  assert.doesNotMatch(s, /changed\.context\.version/);
  assert.ok(s.includes("base_currency: 'USD'"));
  assert.doesNotMatch(s, /api\('patch'/);
});
const reference = 'owner-message:vex014d-new-grant',
  sources = { a: 'hash' },
  build = { index: 'hash' },
  now = Date.now();
const proof = () => ({
  status: 'PASS',
  approval_reference: reference,
  scope: 'PYTHON_NODE_CHROME_NO_APPLICATION_OR_DATABASE',
  created_at: new Date(now).toISOString(),
  source_hashes: sources,
  build_hashes: build,
  contexts: [1440, 390].map((width) => ({
    width,
    ...browserOptions(width),
    keyboard_focus: true,
    observed_touch: true,
    status: 'PASS',
  })),
  cleanup: { web_endpoint_absent: true },
  application_requests: 0,
});
test('fresh bound proof accepts exact matching inputs', () =>
  assert.doesNotThrow(() => validateProof(proof(), reference, sources, build, now)));
for (const key of [
  'status',
  'reference',
  'time',
  'source',
  'build',
  'cleanup',
  'contexts',
  'requests',
])
  test('preflight rejects changed ' + key, () => {
    const p = proof();
    if (key === 'status') p.status = 'FAIL';
    if (key === 'reference') p.approval_reference = null;
    if (key === 'time') p.created_at = new Date(now - 3600001).toISOString();
    if (key === 'source') p.source_hashes = { a: 'different' };
    if (key === 'build') p.build_hashes = { index: 'different' };
    if (key === 'cleanup') p.cleanup.web_endpoint_absent = false;
    if (key === 'contexts') p.contexts[0].status = 'FAIL';
    if (key === 'requests') p.application_requests = 1;
    assert.throws(() => validateProof(p, reference, sources, build, now));
  });
test('embedded lifecycle strengthens existing signed runtime, never implements another database engine', () => {
  const s = bootstrap();
  for (const text of [
    'approved_guard',
    'assert guard is not None',
    INSTANCE,
    'guard.url.port == 55432',
    'local_supplier_fixture=True',
    'run()',
  ])
    assert.ok(s.includes(text));
  assert.doesNotMatch(s, /CREATE DATABASE|DROP DATABASE|resume_drop|terminate_backend/);
  assert.equal(PURPOSE, 'VEX014D_PG');
});
test('Python launch source parses offline; no app/config import or admin credential reaches browser environment', () => {
  const r = spawnSync(
    path.resolve('apps/api/.venv/Scripts/python.exe'),
    ['-I', '-c', 'import ast,sys; ast.parse(sys.stdin.read())'],
    { input: bootstrap() + '\n' + browserLauncher, encoding: 'utf8', windowsHide: true },
  );
  assert.equal(r.status, 0);
  assert.ok(OS_KEYS.includes('LOCALAPPDATA'));
  assert.doesNotMatch(
    browserLauncher,
    /QA_DATABASE_ADMIN_URL|QA_POSTGRES_INSTANCE_MANIFEST|vayujit_api|load_dotenv|read_dotenv|env_file/,
  );
});
test('transport allows local quote/calculation flow but rejects approval, dispatch, marketplace and provider writes', () => {
  assert.equal(allowedRequest('POST', '/api/v1/intelligence/sourcing-economics/quotes'), true);
  for (const p of [
    '/api/v1/intelligence/sourcing/rfqs/00000000-0000-4000-8000-000000000001/approve',
    '/api/v1/marketplaces/amazon/execute',
    '/api/v1/intelligence/supplier-engagement/send',
  ])
    assert.equal(allowedRequest('POST', p), false);
  assert.equal(allowedRequest('DELETE', '/api/v1/products/anything'), false);
});
test('controller rejects absent authorization before any lifecycle or Docker action', () => {
  const r = spawnSync(process.execPath, ['qa/vex014d-pg-controller.mjs'], {
    env: Object.fromEntries(OS_KEYS.filter((k) => process.env[k]).map((k) => [k, process.env[k]])),
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /NEW_EXPLICIT_D_OWNER_GRANT_AND_PROTECTED_ENV_REQUIRED/);
});
test('one exclusive use claim; bounded explicit same-database retry preserves attempts, stdin cleanup, no recovery', async () => {
  const s = await fs.readFile('qa/vex014d-pg-controller.mjs', 'utf8');
  assert.ok(s.indexOf('validateProof(') < s.indexOf('fs.open('));
  assert.ok(s.includes("'wx'"));
  assert.equal((s.match(/bootstrap\(\),/g) || []).length, 1);
  assert.ok(s.includes('child.stdin.end()'));
  assert.doesNotMatch(s, /\.kill\(|resume_drop|DROP DATABASE|CREATE DATABASE/);
  assert.ok(s.includes('AWAIT_SAME_DATABASE_RETRY'));
  assert.ok(s.includes('fs.copyFile'));
  assert.ok(s.includes('attempt <= 3'));
});
test('real browser has no fixture auth, fulfilled API responses, trace or cookie persistence', async () => {
  const s = await fs.readFile('qa/vex014d-pg-browser.mjs', 'utf8');
  for (const x of [
    '#email',
    '#password',
    'auth/logout',
    'auth/me',
    'exact_amounts',
    'Promise.all',
    'browser-expected-linkage.json',
    'NON_QA_ORIGIN_BLOCKED',
  ])
    assert.ok(s.includes(x));
  assert.doesNotMatch(
    s,
    /route\.fulfill|makeFixture|storageState|tracing\.start|QA_DATABASE_ADMIN_URL/,
  );
});
test('readback and final absence reuse signed read-only transaction authority', async () => {
  const s = await fs.readFile('qa/vex014d-pg-probe.mjs', 'utf8');
  for (const x of [
    'buildPersistedProbe',
    'exact_amounts',
    'Decimal',
    'quote_version_snapshot_id',
    'final-absent',
    'intelligence_economic_calculations',
  ])
    assert.ok(s.includes(x));
  assert.doesNotMatch(
    s,
    /INSERT INTO|UPDATE intelligence|DELETE FROM|DROP DATABASE|CREATE DATABASE|resume_drop/,
  );
});
test('complete generated PostgreSQL readback parses without importing or contacting PostgreSQL', async () => {
  const s = await fs.readFile('qa/vex014d-pg-probe.mjs', 'utf8');
  const segments = [...s.matchAll(/String\.raw`([\s\S]*?)`/g)].map((x) =>
    x[1].replace('${INSTANCE}', INSTANCE),
  );
  assert.equal(segments.length, 3);
  const python = buildPersistedProbe(...segments);
  assert.ok(python.includes('SET TRANSACTION READ ONLY'));
  const r = spawnSync(
    path.resolve('apps/api/.venv/Scripts/python.exe'),
    ['-I', '-c', 'import ast,sys; ast.parse(sys.stdin.read())'],
    { input: python, encoding: 'utf8', windowsHide: true },
  );
  assert.equal(r.status, 0);
});
