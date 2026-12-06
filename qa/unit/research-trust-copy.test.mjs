import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { trustCases, unknownReadiness } from '../research-trust-cases.mjs';
test('trust matrix has unique state IDs and each existing policy mode without new provider authority', () => {
  assert.equal(trustCases.length, 26);
  assert.equal(new Set(trustCases.map((c) => c.id)).size, 26);
  for (const mode of ['DISABLED', 'LOCAL_FIXTURE', 'SANDBOX', 'LIVE_READ_ONLY'])
    assert.ok(trustCases.some((c) => c.policy?.mode === mode));
});
test('trust evidence is outside the generated Angular build directory', async () => {
  const source = await fs.readFile('qa/research-trust-offline.mjs', 'utf8');
  assert.ok(source.includes('tmp/qa-trust-copy-evidence/evidence-'));
  assert.ok(source.includes('tmp/qa-trust-copy/browser'));
  assert.ok(!source.includes('tmp/qa-trust-copy/evidence-'));
});
test('negative policy metadata survives JSON transport as missing, not false or connected', () => {
  const state = trustCases.find((c) => c.id === 'live-ready-missing-switch');
  const transported = JSON.parse(JSON.stringify(state.policy));
  assert.equal(Object.hasOwn(transported, 'kill_switch'), false);
  assert.equal(transported.status, 'READY');
  assert.ok(trustCases.some((c) => c.policyError));
  assert.ok(trustCases.some((c) => c.journeyError));
  assert.ok(trustCases.some((c) => c.policy?.status === 'UNAVAILABLE'));
});
test('synthetic unknown readiness/cost remains independent from all trust-copy states', () => {
  assert.equal(unknownReadiness.readiness.overall, 'UNKNOWN');
  assert.equal(unknownReadiness.readiness.economics_calculated, false);
  assert.equal(unknownReadiness.unknown_inputs[0].value, null);
  assert.equal(unknownReadiness.known_inputs.length, 0);
  assert.equal(unknownReadiness.readiness.human_review_required, true);
});
test('recorded live context and disabled current configuration coexist without changing evidence claims', () => {
  const c = trustCases.find((c) => c.id === 'recorded-live-current-disabled');
  assert.equal(c.trust.mode, 'LIVE_READ_ONLY');
  assert.equal(c.policy.mode, 'DISABLED');
  assert.ok(c.policyText.includes('disabled'));
  assert.ok(c.recordText.includes('Journey research context'));
});
test('browser runner is offline/default-denied and records actual axe incompletes without rule suppression', async () => {
  const source = await fs.readFile('qa/research-trust-offline.mjs', 'utf8');
  for (const s of [
    'makeGoalFixture',
    'NON_FIXTURE_ORIGIN',
    'server.close',
    'browser.close',
    'OFFLINE_CONTRACT_ONLY_AUTH_AND_PERSISTENCE_SIMULATED',
    'incomplete:',
  ])
    assert.ok(source.includes(s), s);
  assert.doesNotMatch(
    source,
    /QA_DATABASE_ADMIN_URL|goal-start|runProbe\(|disableRules|pg\.connect|route\.fulfill/,
  );
});
test('mobile logout preserves its historical copy-package exclusion and separate integration acceptance', async () => {
  const backlog = JSON.parse(await fs.readFile('docs/product-extension/backlog.json', 'utf8'));
  assert.equal(backlog.items.length, 52);
  const item = backlog.scoped_follow_ups.find((c) => c.id === 'GOAL-REPLAY-MOBILE-LOGOUT-UI');
  assert.match(item.prior_trust_copy_package_status, /NOT IMPLEMENTED/);
  assert.match(item.status, /REAL_SESSION_INVALIDATION_NOT_VERIFIED/);
  assert.ok(item.reproduction.some((s) => s.includes('390x844')));
  assert.ok(item.acceptance.some((s) => s.includes('HTTP 204')));
  assert.ok(item.acceptance.some((s) => s.includes('700px')));
  assert.ok(item.dependencies.some((s) => s.includes('Separate owner authorization')));
});
