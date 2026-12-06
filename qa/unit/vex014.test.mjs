import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
test('original 52-candidate baseline remains unchanged by the quote package', async () => {
  const b = JSON.parse(await fs.readFile('docs/product-extension/backlog.json', 'utf8'));
  assert.equal(
    crypto.createHash('sha256').update(JSON.stringify(b.items)).digest('hex'),
    '73cf8755f1df7e54f977b9e7af485d11808104554310c902623d56d91b0a1909',
  );
});
test('legacy compare delegates to the read-only gate and pins owner plus requirement version', async () => {
  const code = await fs.readFile('apps/api/vayujit_api/intelligence/sourcing_service.py', 'utf8');
  const fn = code.slice(
    code.indexOf('def compare_quotes('),
    code.indexOf('def create_sample_request('),
  );
  for (const s of [
    'project_legacy_quotes',
    'get_owned(db, RequestForQuote, owner.id, rfq_id)',
    'SourcingRequirementVersion.version == rfq.requirement_version',
    'SupplierQuoteLine.owner_id == owner.id',
  ])
    assert.ok(fn.includes(s), s);
  assert.doesNotMatch(fn, /len\(currencies\) <= 1|\.commit\(|\.add\(|\.flush\(/);
});
test('quote projection contains no unit, tier or FX calculator or database dependency', async () => {
  const code = await fs.readFile(
    'apps/api/vayujit_api/intelligence/legacy_quote_comparability.py',
    'utf8',
  );
  for (const s of [
    '"ranking_eligible": False',
    '"best_quote_id": None',
    '"status": "NOT_PERFORMED"',
    'source_record',
    'requirement_version',
  ])
    assert.ok(code.includes(s), s);
  assert.doesNotMatch(code, /from sqlalchemy|import requests|import httpx|from vayujit_api\.core/);
});
test('backend QA actively denies application/config/database imports and labels query simulation', async () => {
  const code = await fs.readFile('qa/vex014_backend_check.py', 'utf8');
  for (const s of [
    'APPLICATION_CONFIG_OR_DATABASE_IMPORT_DENIED',
    'ReadOnlySession',
    'REAL_SOURCE_FUNCTIONS_AND_ROUTING_WITH_SYNTHETIC_AUTH_QUERY_SESSION_NO_DATABASE',
    'existing_pure_economics_regressions',
  ])
    assert.ok(code.includes(s), s);
  assert.doesNotMatch(
    code,
    /create_engine\(|SessionFactory\(|reset_test_schema\(|DATABASE_ADMIN_URL/,
  );
});
test('browser QA validates generated source hashes, blocks outside origins and closes owned resources', async () => {
  const code = await fs.readFile('qa/vex014-browser.mjs', 'utf8');
  for (const s of [
    'source_sha256',
    'PROJECTION_FIXTURES_STALE',
    'NON_FIXTURE_ORIGIN',
    'server.close',
    'browser.close',
    'incomplete:',
    'SIMULATED_NO_DATABASE',
  ])
    assert.ok(code.includes(s), s);
  assert.doesNotMatch(code, /disableRules|pg\.connect|route\.fulfill|QA_DATABASE_ADMIN_URL/);
});
test('new evidence scroller is named and keyboard-focusable within a local strong-focus scope', async () => {
  const code = await fs.readFile(
    'apps/web/src/app/intelligence/sourcing-workspace.component.ts',
    'utf8',
  );
  assert.match(code, /tabindex="0"\s+role="region"/);
  assert.match(code, /#comparison \{\s*--vj-focus: var\(--vj-color-brand-strong\)/);
  assert.match(code, /HUMAN selection does not make incomplete or incompatible quotes comparable/);
});
