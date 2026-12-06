import test from 'node:test';
import assert from 'node:assert/strict';
import { allowRequest } from '../safety.mjs';
import { bootstrap, probe, validHandoffSession } from '../persisted-handoff-profile.mjs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import http from 'node:http';
import { serve } from '../server.mjs';
const origin = 'http://127.0.0.1:49999';
const allow = (p, m) => allowRequest(origin + p, m, origin, 'HANDOFF');
test('browser session is token-marked, migrated, synthetic, disabled and exact loopback only', () => {
  const s = {
    status: 'READY',
    schema: 'ALEMBIC_HEAD',
    synthetic: true,
    provider_mode: 'DISABLED',
    token: '1234567890abcdef',
    web_port: 49999,
    origin,
  };
  assert.equal(validHandoffSession(s), true);
  for (const changes of [
    { origin: 'https://example.org' },
    { origin: 'http://127.0.0.1:8000' },
    { provider_mode: 'LIVE_READ_ONLY' },
    { synthetic: false },
    { schema: 'ORM_METADATA' },
    { token: 'invalid' },
  ])
    assert.equal(validHandoffSession({ ...s, ...changes }), false);
});
test('profile permits real owner sign-in and logout', () => {
  for (const p of ['setup-owner', 'login', 'logout'])
    assert.equal(allow('/api/v1/auth/' + p, 'POST'), true);
});
test('only local draft versioned save is admitted', () => {
  assert.equal(allow('/api/v1/catalog/listing-drafts/abc-def', 'PATCH'), true);
  for (const p of ['review', 'authorize', 'execute', 'publish'])
    assert.equal(allow('/api/v1/catalog/listing-drafts/abc-def/' + p, 'POST'), false);
});
test('marketplace accounts, commercial dispatch, restart and external origins denied', () => {
  for (const p of [
    '/api/v1/marketplaces/accounts',
    '/api/v1/orders/fake/events',
    '/__qa/restart',
    '/api/v1/intelligence/sourcing/rfqs',
  ])
    assert.equal(allow(p, 'POST'), false);
  assert.equal(allowRequest('https://example.org', 'GET', origin, 'HANDOFF'), false);
});
test('bootstrap requires attested guard, migrations and strict disabled profile', () => {
  for (const s of [
    'guard is not None',
    "'--migrate'",
    "== 'DISABLED'",
    's.connect',
    'local_supplier_fixture=True',
  ])
    assert.ok(bootstrap.includes(s));
  assert.ok(!bootstrap.includes('dependency_overrides'));
});
test('independent probe is read-only and checks INR, exact identity and schema heads', () => {
  for (const s of [
    'SET TRANSACTION READ ONLY',
    'get_heads()',
    "== 'INR'",
    "== ids['product']",
    "== 'DROPPED'",
    'ck_users_single_owner',
  ])
    assert.ok(probe.includes(s));
  assert.ok(!probe.includes('DROP DATABASE'));
});
test('embedded Python compiles without creating a database or importing the application', () => {
  const p = spawnSync(
    path.resolve('apps/api/.venv/Scripts/python.exe'),
    ['-c', 'import ast,sys; ast.parse(sys.argv[1]); ast.parse(sys.argv[2])', bootstrap, probe],
    { windowsHide: true },
  );
  assert.equal(p.status, 0);
});
test('synthetic fixture DNS never authorizes any external socket', () => {
  const p = spawnSync(
    path.resolve('apps/api/.venv/Scripts/python.exe'),
    [
      '-c',
      String.raw`
import socket
from qa.network_guard import restrict_egress
restrict_egress(55432,local_supplier_fixture=True)
assert socket.getaddrinfo('example.org',443)[0][4][0] == '93.184.216.34'
for address in [('93.184.216.34',443),('127.0.0.1',5432)]:
    s=socket.socket()
    try:
        try: s.connect(address)
        except OSError as e: assert str(e) == 'QA_EGRESS_DENIED'
        else: raise AssertionError('unsafe connection')
    finally: s.close()
`,
    ],
    { windowsHide: true },
  );
  assert.equal(p.status, 0);
});
test('real proxy passes only LOCAL_FIXTURE supplier preparation and denies live/execution', async () => {
  let calls = 0;
  const upstream = http.createServer((req, res) => {
    calls++;
    req.resume();
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
  });
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  let proxy;
  try {
    proxy = await serve(0, upstream.address().port, 'HANDOFF', null, {
      root: 'tmp/qa-persisted-handoff-build/browser',
    });
    const base = `http://127.0.0.1:${proxy.address().port}`;
    const post = (p, body) =>
      fetch(base + p, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    assert.equal(
      (await post('/api/v1/intelligence/suppliers/research', { mode: 'LIVE_READ_ONLY' })).status,
      403,
    );
    assert.equal(
      (await post('/api/v1/intelligence/suppliers/research', { mode: 'LOCAL_FIXTURE' })).status,
      200,
    );
    assert.equal((await post('/api/v1/marketplaces/accounts', {})).status, 403);
    assert.equal(calls, 1);
  } finally {
    if (proxy) await new Promise((r) => proxy.close(r));
    await new Promise((r) => upstream.close(r));
  }
});
