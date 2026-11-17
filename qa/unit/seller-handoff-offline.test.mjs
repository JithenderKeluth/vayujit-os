import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFixture } from '../seller-handoff-offline-fixture.mjs';
const url = (path) => new URL('http://127.0.0.1/api/v1' + path);
function login(f) {
  assert.equal(
    f.handle('POST', url('/auth/login'), {
      email: 'offline@example.test',
      password: 'OfflineFixtureOnly!',
    }).status,
    200,
  );
}
test('the one offline fixture has no active journey and retains explicit synthetic lineage', () => {
  const f = makeFixture();
  login(f);
  assert.deepEqual(f.handle('GET', url('/commerce-journeys/active'), {}).body, { journey: null });
  const r = f.handle(
    'GET',
    url('/intelligence/suppliers/research-results?opportunity_id=' + f.ids.op),
    {},
  );
  assert.equal(r.body.product_context.product_id, f.ids.product);
  assert.equal(r.body.execution_mode, 'DISABLED');
  assert.equal(r.body.suppliers[0].freshness.sources[0].synthetic, true);
});
test('fixture saves require simulated login and reject mismatched canonical identity', () => {
  const f = makeFixture();
  const p = url('/intelligence/sourcing-economics/contexts');
  assert.equal(f.handle('POST', p, {}).status, 401);
  login(f);
  assert.equal(f.handle('POST', p, { product_opportunity_id: 'wrong' }).status, 409);
  assert.equal(f.state.context, null);
  assert.equal(f.state.writes.length, 0);
});
test('explicit fixture context and local draft remain incomplete and do not authorize providers', () => {
  const f = makeFixture();
  login(f);
  const c = f.handle('POST', url('/intelligence/sourcing-economics/contexts'), {
    product_opportunity_id: f.ids.op,
    product_id: f.ids.product,
    canonical_supplier_id: f.ids.supplier,
    base_currency: 'INR',
    target_quantity: 12,
  }).body.context;
  assert.equal(c.status, 'DRAFT');
  const d = f.handle('POST', url('/catalog/products/' + f.ids.product + '/listing-drafts'), {
    channel: 'amazon_in',
  }).body;
  assert.equal(d.product_id, f.ids.product);
  assert.equal(d.intended_price_amount, null);
  assert.equal(d.human_review_state, 'not_reviewed');
  assert.equal(d.readiness_state, 'BLOCKED');
  assert.ok(d.missing_fields.length);
});
test('offline fixture default-denies acquisition approvals and external execution paths', () => {
  const f = makeFixture();
  login(f);
  for (const path of [
    '/intelligence/suppliers/research',
    '/intelligence/live-supplier-certification/authorizations',
    '/publishing/execute',
    '/catalog/listing-drafts/x/review',
  ])
    assert.equal(f.handle('POST', url(path), {}).status, 503);
  assert.equal(f.state.writes.length, 0);
});

test('missing reference never substitutes an opportunity ID or another Product', () => {
  const f = makeFixture();
  login(f);
  f.state.catalogState = 'missing-reference';
  const result = f.handle(
    'GET',
    url('/intelligence/suppliers/research-results?opportunity_id=' + f.ids.op),
    {},
  );
  assert.equal(result.body.product_context.product_id, null);
  assert.equal(result.body.product_context.opportunity_id, f.ids.op);
  assert.equal(f.state.writes.length, 0);
});

test('deleted and inaccessible fixture Products deny detail/readiness without data or writes', () => {
  const f = makeFixture();
  login(f);
  for (const [state, status] of [
    ['deleted', 404],
    ['inaccessible', 403],
  ]) {
    f.state.catalogState = state;
    for (const suffix of ['', '/readiness']) {
      const result = f.handle('GET', url(`/catalog/products/${f.ids.product}${suffix}`), {});
      assert.equal(result.status, status);
      assert.equal(result.body.product, undefined);
    }
  }
  assert.equal(f.state.writes.length, 0);
  assert.equal(f.state.unexpected.length, 0);
});

test('the one permitted fixture currency correction is version checked and cannot approve or complete a draft', () => {
  const f = makeFixture();
  login(f);
  const draft = f.handle('POST', url(`/catalog/products/${f.ids.product}/listing-drafts`), {
    channel: 'amazon_in',
  }).body;
  const correction = {
    version: draft.version,
    title: draft.title,
    description: draft.description,
    category: draft.category,
    image_refs: [],
    intended_price_amount: null,
    intended_currency: 'INR',
    compliance: {},
  };
  const endpoint = url(`/catalog/listing-drafts/${f.ids.draft}`);
  assert.equal(f.handle('PATCH', endpoint, { ...correction, version: 0 }).status, 409);
  assert.equal(
    f.handle('PATCH', endpoint, { ...correction, intended_price_amount: '100' }).status,
    422,
  );
  assert.equal(f.state.draft.version, 1);
  assert.equal(f.handle('PATCH', endpoint, correction).status, 200);
  assert.equal(f.handle('PATCH', endpoint, correction).status, 409);
  assert.equal(f.state.draft.version, 2);
  assert.equal(f.state.draft.product_id, f.ids.product);
  assert.equal(f.state.draft.channel, 'amazon_in');
  assert.equal(f.state.draft.human_review_state, 'not_reviewed');
  assert.equal(f.state.draft.readiness_state, 'BLOCKED');
  assert.equal(f.state.draft.intended_price_amount, null);
  assert.deepEqual(f.state.draft.missing_fields, [
    'images',
    'intended_price',
    'compliance_information',
  ]);
});
