import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import {
  goalBootstrap,
  goalProbe,
  goalInstance,
  goalPurpose,
  validGoalApprovalReference,
  validGoalSession,
  syntheticGoalSpecs,
  safeGoalGuidancePayload,
  validGoalLogoutContinuation,
} from '../persisted-goal-guidance-profile.mjs';
import { allowRequest } from '../safety.mjs';
import { serve } from '../server.mjs';
const token = '1234567890abcdef',
  origin = 'http://127.0.0.1:49999',
  id = '20000000-0000-4000-8000-000000000001';
const session = {
  status: 'READY',
  schema: 'ALEMBIC_HEAD',
  synthetic: true,
  provider_mode: 'DISABLED',
  token,
  web_port: 49999,
  api_port: 49998,
  controller_pid: 12345,
  origin,
  purpose: goalPurpose,
  phase: 'GOAL_GUIDANCE',
  database: `vayujit_qa${token}_test`,
  approval_reference: 'owner-message:unit-check-only',
  attestation: {
    instance_id: goalInstance,
    endpoint: '127.0.0.1:55432',
    role: 'vayujit_qa_admin',
    container_id: 'a'.repeat(64),
  },
};
test('same-run continuation is restricted to the exact completed fixture and logout-timing failure boundary', () => {
  const owner = '20000000-0000-4000-8000-000000000003';
  const ids = {
    token,
    owner,
    goals: syntheticGoalSpecs(token).map((payload, i) => ({
      payload,
      id: `20000000-0000-4000-8000-00000000000${i + 1}`,
    })),
  };
  const previous = {
    token,
    status: 'FAIL',
    browser_closed: true,
    checks: [...Array.from({ length: 5 }, () => ({ status: 'PASS' })), { status: 'FAIL' }],
    stage:
      '1440: real logout makes A inaccessible; fresh context sign-in restores URL scope plus saved values',
  };
  const baseline = {
    database: session.database,
    instance_id: goalInstance,
    marker_verified: true,
    read_only: true,
    goals: ids.goals.map((g) => ({ id: g.id, owner_id: owner })),
  };
  assert.equal(validGoalLogoutContinuation(session, ids, previous, baseline), true);
  for (const altered of [
    { ...previous, status: 'PASS' },
    { ...previous, token: 'other' },
    { ...previous, stage: 'other' },
    { ...previous, checks: previous.checks.slice(1) },
  ])
    assert.equal(validGoalLogoutContinuation(session, ids, altered, baseline), false);
  assert.equal(
    validGoalLogoutContinuation(session, { ...ids, token: 'other' }, previous, baseline),
    false,
  );
  assert.equal(
    validGoalLogoutContinuation(session, ids, previous, { ...baseline, marker_verified: false }),
    false,
  );
});
test('logout assertions await actual 204/UI completion before checking unauthorized access', async () => {
  const source = await fs.readFile('qa/persisted-goal-guidance-browser.mjs', 'utf8');
  const branch = source.slice(
    source.indexOf('if (await logout.isVisible())'),
    source.indexOf('await run.c.close()'),
  );
  assert.ok(branch.includes('await loggedOut'));
  assert.ok(branch.indexOf('await loggedOut') < branch.indexOf("'auth/me'"));
  assert.ok(branch.includes("'auth/logout', {}, 204"));
});
test('goal session binds purpose, signed-instance identity, role, database token and disabled provider mode', () => {
  assert.equal(validGoalSession(session), true);
  for (const changes of [
    { purpose: 'HANDOFF' },
    { phase: 'HANDOFF' },
    { database: 'vayujit' },
    { provider_mode: 'LIVE_READ_ONLY' },
    { origin: 'http://localhost:49999' },
    { schema: 'ORM_METADATA' },
    { synthetic: false },
    { approval_reference: undefined },
    { attestation: { ...session.attestation, instance_id: 'other' } },
    { attestation: { ...session.attestation, role: 'postgres' } },
  ])
    assert.equal(validGoalSession({ ...session, ...changes }), false);
});
test('approval reference rejects missing/placeholder values and does not claim to grant authority', () => {
  for (const v of [undefined, '', 'approved', 'owner-message:PENDING', 'owner-message:REPLACE_ME'])
    assert.equal(validGoalApprovalReference(v), false);
  assert.equal(validGoalApprovalReference('owner-message:new-explicit-grant'), true);
});
test('exactly two distinct synthetic goal specs preserve unknown cost and supported context fields', () => {
  const specs = syntheticGoalSpecs(token);
  assert.equal(specs.length, 2);
  assert.notEqual(specs[0].idempotency_key, specs[1].idempotency_key);
  assert.notEqual(specs[0].structured_goal.marketplace, specs[1].structured_goal.marketplace);
  for (const s of specs) {
    assert.match(s.raw_goal, /QA SYNTHETIC/);
    assert.equal(s.structured_goal.supplier_price, null);
    assert.equal(s.provenance.mode, 'DISABLED');
    assert.equal(s.provenance.fixture_run_token, token);
    assert.equal(s.structured_goal.commerce_context.currency, 'INR');
  }
  assert.throws(() => syntheticGoalSpecs('../vayujit'), /TOKEN_DENIED/);
});
test('required read paths admit only application auth/goal/journey and explicit shell data', () => {
  for (const p of [
    '/api/v1/auth/me',
    '/api/v1/auth/setup-status',
    '/api/v1/settings',
    '/api/v1/intelligence/business-agent/goals',
    `/api/v1/intelligence/business-agent/goals/${id}/plan`,
    `/api/v1/intelligence/business-agent/goals/${id}/runs/latest`,
    `/api/v1/commerce-journeys/${id}`,
    '/api/v1/commerce-journeys/active',
    '/__qa/witness',
  ])
    assert.equal(allowRequest(origin + p, 'GET', origin, 'GOAL_GUIDANCE'), true, p);
  for (const p of [
    '/api/v1/intelligence/external/search',
    '/api/v1/intelligence/suppliers/research-results',
    '/__qa/wp7a7/state',
  ])
    assert.equal(allowRequest(origin + p, 'GET', origin, 'GOAL_GUIDANCE'), false, p);
  assert.equal(allowRequest('https://example.org', 'GET', origin, 'GOAL_GUIDANCE'), false);
});
test('mutation paths default-deny runs, plans, decisions, suppliers, accounts and publishing', () => {
  for (const p of [
    `/api/v1/intelligence/business-agent/goals/${id}/plan`,
    `/api/v1/intelligence/business-agent/goals/${id}/runs`,
    `/api/v1/commerce-journeys/${id}/decision`,
    '/api/v1/marketplaces/accounts',
    '/api/v1/intelligence/suppliers/research',
    '/api/v1/publishing/execute',
    '/__qa/restart',
  ])
    assert.equal(allowRequest(origin + p, 'POST', origin, 'GOAL_GUIDANCE'), false, p);
  for (const m of ['PATCH', 'DELETE', 'PUT'])
    assert.equal(
      allowRequest(
        origin + '/api/v1/intelligence/business-agent/goals/' + id,
        m,
        origin,
        'GOAL_GUIDANCE',
      ),
      false,
    );
});
test('goal payload guard binds both idempotency keys to this run and rejects any other synthetic/real inputs', () => {
  const p = '/api/v1/intelligence/business-agent/goals',
    a = syntheticGoalSpecs(token)[0];
  assert.equal(safeGoalGuidancePayload(p, JSON.parse(JSON.stringify(a)), token), true);
  assert.equal(safeGoalGuidancePayload(p, a), false);
  assert.equal(safeGoalGuidancePayload(p, syntheticGoalSpecs('0000000000000000')[0], token), false);
  for (const changed of [
    { ...a, raw_goal: 'Real business' },
    { ...a, execute: true },
    { ...a, structured_goal: { ...a.structured_goal, supplier_price: 0 } },
    { ...a, provenance: { ...a.provenance, mode: 'LOCAL_FIXTURE' } },
  ])
    assert.equal(safeGoalGuidancePayload(p, changed, token), false);
});
test('context confirmation accepts only the supported exact synthetic pair and no consequential approval', () => {
  const p = `/api/v1/commerce-journeys/${id}/context-confirmation`,
    a = { confirmed: true, ...syntheticGoalSpecs(token)[0].structured_goal.commerce_context };
  assert.equal(safeGoalGuidancePayload(p, JSON.parse(JSON.stringify(a)), token), true);
  for (const changed of [
    { ...a, confirmed: false },
    { ...a, approved: true },
    { ...a, budget_amount: 100000 },
    { ...a, currency: 'USD' },
    { ...a, constraints: [] },
  ])
    assert.equal(safeGoalGuidancePayload(p, changed, token), false);
});
test('bootstrap is strict disabled, migration-only and exact-instance guarded; no supplier DNS fixture', () => {
  for (const text of [
    "== 'GOAL_GUIDANCE'",
    'guard is not None',
    goalInstance,
    "'--migrate'",
    "== 'DISABLED'",
    "== 'true'",
    'local_supplier_fixture=False',
  ])
    assert.ok(goalBootstrap.includes(text), text);
  assert.ok(!goalBootstrap.includes('dependency_overrides'));
  assert.ok(!goalBootstrap.includes('local_supplier_fixture=True'));
});
test('embedded bootstrap/probe parse and SQL statements are read-only without importing application or connecting', () => {
  const script = String.raw`import ast,sys
ast.parse(sys.argv[1]); tree=ast.parse(sys.argv[2])
for node in ast.walk(tree):
    if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and node.func.id=='text':
        value=node.args[0]
        while isinstance(value,ast.BinOp): value=value.left
        assert isinstance(value,ast.Constant)
        assert value.value.lower().startswith(('select ','set transaction read only'))
`;
  const p = spawnSync(
    path.resolve('apps/api/.venv/Scripts/python.exe'),
    ['-c', script, goalBootstrap, goalProbe],
    { windowsHide: true },
  );
  assert.equal(p.status, 0, p.stderr?.toString());
});
test('probe covers baseline/final two-row identity, creation order, unchanged B and exact confirmation', () => {
  for (const text of [
    'SET TRANSACTION READ ONLY',
    "rows[0]['created_at'] < rows[1]['created_at']",
    'snapshots[1] == before[1]',
    "rows[0]['id']",
    'baseline-proof.json',
    "== 'DROPPED'",
    'ck_users_single_owner',
    'get_heads()',
    'test_database_marker',
    "record['oid']",
  ])
    assert.ok(goalProbe.includes(text), text);
  assert.ok(!goalProbe.includes('DROP DATABASE'));
  assert.ok(!goalProbe.includes('UPDATE '));
});
test('goal-start refuses missing approval before protected config, Docker, database or session creation', async () => {
  const dir = path.resolve('tmp/qa-persisted-goal-guidance'),
    before = await fs.readdir(dir).catch(() => []);
  const env = {
    ...process.env,
    QA_DATABASE_ADMIN_URL: 'SENSITIVE_SENTINEL_NEVER_PRINT',
    QA_POSTGRES_INSTANCE_MANIFEST: 'SENSITIVE_MANIFEST',
  };
  delete env.QA_GOAL_GUIDANCE_APPROVAL_REFERENCE;
  const p = spawnSync(process.execPath, ['qa/persisted-handoff-session.mjs', 'goal-start'], {
    env,
    windowsHide: true,
  });
  const output = p.stdout.toString() + p.stderr.toString();
  assert.notEqual(p.status, 0);
  assert.match(output, /NEW_EXPLICIT_OWNER_LIFECYCLE_APPROVAL_REQUIRED/);
  assert.doesNotMatch(output, /SENSITIVE_SENTINEL|SENSITIVE_MANIFEST/);
  assert.deepEqual(await fs.readdir(dir).catch(() => []), before);
});
test('browser adapter uses actual login and responses, request-start evidence and new contexts, not auth mocks', async () => {
  const text = await fs.readFile('qa/persisted-goal-guidance-browser.mjs', 'utf8');
  for (const t of [
    "'#password'",
    'REAL_LOGIN_NEW_CONTEXT_NO_STORAGE_STATE',
    "p.on('request'",
    'goal-baseline',
    'goal-readback',
    'await run.c.close()',
    'await browser.close()',
    '401',
    '404',
  ])
    assert.ok(text.includes(t), t);
  assert.doesNotMatch(text, /route\.fulfill|addCookies\(|storageState\s*:/);
});
test('owned proxy admits exact goals/confirmation but never forwards invalid or provider mutations', async () => {
  const calls = [],
    upstream = http.createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      calls.push({ path: req.url, body });
      res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
    });
  await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve));
  let proxy, root;
  try {
    root = await fs.mkdtemp(path.resolve('tmp/qa-goal-proxy-unit-'));
    await fs.writeFile(path.join(root, 'index.html'), '<p>Transport stub only</p>');
    proxy = await serve(0, upstream.address().port, 'GOAL_GUIDANCE', null, {
      root,
      goalToken: token,
    });
    const base = `http://127.0.0.1:${proxy.address().port}`;
    const post = (p, body) =>
      fetch(base + p, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    const endpoint = '/api/v1/intelligence/business-agent/goals';
    assert.equal((await post(endpoint, syntheticGoalSpecs(token)[0])).status, 200);
    assert.equal((await post(endpoint, syntheticGoalSpecs('0000000000000000')[0])).status, 403);
    assert.equal(
      (await post('/api/v1/intelligence/suppliers/research', { mode: 'LOCAL_FIXTURE' })).status,
      403,
    );
    const p = `/api/v1/commerce-journeys/${id}/context-confirmation`,
      body = { confirmed: true, ...syntheticGoalSpecs(token)[0].structured_goal.commerce_context };
    assert.equal((await post(p, body)).status, 200);
    assert.equal((await post(p, { ...body, approved: true })).status, 403);
    assert.equal(calls.length, 2);
  } finally {
    if (proxy) await new Promise((resolve) => proxy.close(resolve));
    await new Promise((resolve) => upstream.close(resolve));
    if (root) {
      assert.ok(root.startsWith(path.resolve('tmp') + path.sep));
      await fs.unlink(path.join(root, 'index.html'));
      await fs.rmdir(root);
    }
  }
});
