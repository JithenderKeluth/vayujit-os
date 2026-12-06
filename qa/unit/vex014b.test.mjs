import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
test('B preserves the original A pure legacy gate byte for byte', async () => {
  assert.equal(
    crypto
      .createHash('sha256')
      .update(await fs.readFile('apps/api/vayujit_api/intelligence/legacy_quote_comparability.py'))
      .digest('hex'),
    '4a6a0716a15354c6ca872a2967c7398eca2883116c5caae5d88cfbddda6446a0',
  );
});
test('B quote schema reserves structured namespace and preserves Decimal scale explicitly', async () => {
  const s = await fs.readFile('apps/api/vayujit_api/intelligence/sourcing_schemas.py', 'utf8');
  assert.match(s, /unit_price: Decimal = Field\(ge=0, max_digits=18, decimal_places=4/);
  assert.match(s, /commercial_terms: RecordedCommercialTerms \| None/);
  assert.match(s, /if TERMS_KEY in value/);
});
test('B normalization is identity-only and never silently converts FX or pack sizes', async () => {
  const s = await fs.readFile(
    'apps/api/vayujit_api/intelligence/recorded_quote_normalization.py',
    'utf8',
  );
  for (const v of [
    'EXPLICIT_IDENTICAL_UNIT_PACK_ONE',
    'NOT_APPLIED_SAME_CURRENCY_REQUIRED',
    'RECORDED_MERCHANDISE_UNIT_PRICE_ONLY_NOT_LANDED_OR_BEST_SUPPLIER',
    'rate, date and source',
    'terms.pack_size != 1',
  ])
    assert.ok(s.includes(v), v);
  assert.doesNotMatch(s, /create_engine\(|\.commit\(|requests\.|httpx\./);
});
test('B behavioral harness has an exact in-memory engine and no production settings bootstrap', async () => {
  const s = await fs.readFile('qa/vex014b_backend_check.py', 'utf8');
  assert.match(s, /sqlite\+pysqlite:\/\/\/:memory:/);
  assert.match(s, /APPLICATION_IMPORT_DENIED/);
  assert.match(s, /IDENTITY_STAND_INS/);
  assert.match(s, /store\.engine\.dispose\(/);
  assert.doesNotMatch(
    s,
    /os\.environ|dotenv|QA_DATABASE_ADMIN_URL|psycopg\.connect|postgresql:\/\//,
  );
});
test('B browser owns backend/server resources, blocks off-origin requests and labels simulated auth', async () => {
  const s = await fs.readFile('qa/vex014b-browser.mjs', 'utf8');
  for (const v of [
    'AUTH_AND_NON_SOURCING_API_SIMULATED',
    'SYNTHETIC_SQLITE_ONLY_NO_REAL_AUTH',
    'NON_FIXTURE_ORIGIN',
    'child.kill()',
    'server.close',
    'browser.close',
    'backend_endpoint_absent',
  ])
    assert.ok(s.includes(v), v);
  assert.doesNotMatch(s, /disableRules|QA_DATABASE_ADMIN_URL|DATABASE_URL|dotenv/);
});
test('B leaves HUMAN approvals and authoritative Economics input separate from advisory price order', async () => {
  const s = await fs.readFile(
    'apps/web/src/app/intelligence/sourcing-workspace.component.ts',
    'utf8',
  );
  assert.match(s.replace(/\s+/g, ' '), /not landed cost, profitability or best supplier/);
  assert.match(s, /expected_previous_version/);
  assert.match(s, /HUMAN selection does not make incomplete or incompatible quotes comparable/);
  assert.match(s, /No pack conversion or FX occurs/);
});
