import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGoalFixture, goalIds } from '../goal-context-fixture.mjs';
const call = (f, method, path, body = {}) =>
  f.handle(method, new URL('http://127.0.0.1/api/v1' + path), body);
function signed() {
  const f = makeGoalFixture();
  f.base.state.signedIn = true;
  return f;
}
test('goal fixture requires synthetic sign-in for journey reads', () => {
  const f = makeGoalFixture();
  assert.equal(call(f, 'GET', '/commerce-journeys/' + goalIds.a).status, 401);
});
test('newest active goal differs from explicit saved goal and retains unknowns', () => {
  const f = signed();
  assert.equal(call(f, 'GET', '/commerce-journeys/active').body.journey.goal_id, goalIds.b);
  assert.equal(call(f, 'GET', '/commerce-journeys/' + goalIds.a).body.journey.goal_id, goalIds.a);
  assert.match(f.journey(goalIds.a).trust.label, /Synthetic/);
  assert.deepEqual(f.goals[1].unresolved_questions, ['supplier price']);
});
test('unknown and inaccessible goal IDs never return an active substitute', () => {
  const f = signed();
  f.state.denied.add(goalIds.a);
  for (const id of [goalIds.a, 'missing'])
    assert.equal(call(f, 'GET', '/commerce-journeys/' + id).status, 404);
});
test('fixture mutation default-denies non-confirmation actions', () => {
  const f = signed();
  assert.equal(call(f, 'POST', '/commerce-journeys/' + goalIds.a).status, 403);
  assert.equal(f.state.writes.length, 0);
  assert.equal(call(f, 'POST', '/intelligence/business-agent/goals', {}).status, 503);
});
test('confirmation requires explicit identical context and only changes displayed fixture goal', () => {
  const f = signed(),
    p = '/commerce-journeys/' + goalIds.a + '/context-confirmation';
  assert.equal(call(f, 'POST', p, { confirmed: true, currency: 'USD' }).status, 409);
  assert.equal(f.state.writes.length, 0);
  assert.equal(
    call(
      f,
      'POST',
      p,
      JSON.parse(JSON.stringify({ confirmed: true, ...f.journey(goalIds.a).context.values })),
    ).status,
    200,
  );
  assert.equal(f.journey(goalIds.a).context_confirmation.required, false);
  assert.equal(f.journey(goalIds.b).context_confirmation.required, true);
  assert.deepEqual(f.state.writes, [
    { operation: 'fixture_context_confirmation', goal_id: goalIds.a },
  ]);
});
test('transient failures, delay and legitimate empty differ from unavailable reads', () => {
  const f = signed();
  f.state.failOnce.add(goalIds.a);
  assert.equal(call(f, 'GET', '/commerce-journeys/' + goalIds.a).status, 503);
  f.state.delay[goalIds.a] = 700;
  assert.equal(call(f, 'GET', '/commerce-journeys/' + goalIds.a).delay, 700);
  f.state.activeFailure = true;
  assert.equal(call(f, 'GET', '/commerce-journeys/active').status, 503);
  f.state.activeFailure = false;
  f.state.activeEmpty = true;
  assert.equal(call(f, 'GET', '/commerce-journeys/active').body.journey, null);
});
