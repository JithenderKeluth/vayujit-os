import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
test('saved comparisons reuse the existing calculation and audit authority', async () => {
  const s = await fs.readFile(
    'apps/api/vayujit_api/intelligence/sourcing_comparison_service.py',
    'utf8',
  );
  for (const value of [
    'compare_quotes(db, owner, rfq_id)',
    'record_event(',
    'expected_evaluation_fingerprint',
    'recompute_of',
    'dependency_fingerprint',
  ])
    assert.ok(s.includes(value), value);
  assert.doesNotMatch(
    s,
    /approve_decision\(|shortlist_supplier\(|dispatch_rfq\(|requests\.|httpx\./,
  );
});
test('snapshot ownership and historical references do not cascade with quotes or product', async () => {
  const s = await fs.readFile(
    'apps/api/vayujit_api/intelligence/sourcing_comparison_models.py',
    'utf8',
  );
  assert.match(s, /ForeignKey\("users.id", ondelete="RESTRICT"\)/);
  assert.doesNotMatch(
    s,
    /ForeignKey\("(?:products|intelligence_rfqs|intelligence_supplier_quotes)/,
  );
  assert.match(s, /"before_update"/);
  assert.match(s, /"before_delete"/);
});
test('migration adds SQL immutability and refuses nonempty downgrade under a lock', async () => {
  const s = await fs.readFile(
    'apps/api/alembic/versions/20261208_0151_sourcing_quote_comparisons.py',
    'utf8',
  );
  for (const value of [
    'BEFORE UPDATE OR DELETE',
    'HISTORY_DOWNGRADE_REFUSED',
    'ACCESS EXCLUSIVE',
    '20261207_0150',
  ])
    assert.ok(s.includes(value), value);
});
test('new PostgreSQL entry must require a fresh reference and signed instance before lifecycle creation', async () => {
  const s = await fs.readFile('qa/fixture_server.py', 'utf8');
  const branch = s.slice(
    s.indexOf('if os.environ.get("QA_PHASE") == "VEX014C"'),
    s.indexOf('if os.environ.get("QA_WORK_PACKAGE")'),
  );
  for (const value of [
    'guarded_instance is None',
    'test_vex014_durable_postgres.py',
    'QA_VEX014C_APPROVAL_REFERENCE',
    'VEX014C_EXACT_INSTANCE_REQUIRED',
    'VEX014C_FRESH_EVIDENCE_PATH_REQUIRED',
  ])
    assert.ok(branch.includes(value), value);
  assert.ok(
    s.indexOf('VEX014C_FRESH_OWNER_GRANT') < s.indexOf('guarded_instance.create(args.token)'),
  );
});
test('prepared PostgreSQL test binds both URLs and verifies signed schema before any client fixture', async () => {
  const s = await fs.readFile('apps/api/tests/test_vex014_durable_postgres.py', 'utf8');
  for (const value of [
    'allow_module_level=True',
    'VAYUJIT_TEST_DATABASE_URL',
    'get_settings().database_url',
    'vayujit_qa_admin',
    '55432',
    'vex014c-pg-probe.mjs',
    'schema',
  ])
    assert.ok(s.includes(value), value);
  assert.ok(s.indexOf('_probe') < s.indexOf('def test_guarded_'));
});
test('PostgreSQL probe reuses read-only signed lifecycle code and cannot mutate a database', async () => {
  const s = await fs.readFile('qa/vex014c-pg-probe.mjs', 'utf8');
  assert.match(s, /buildPersistedProbe/);
  assert.match(s, /EXACT_VEX014C_FOLDER_REQUIRED/);
  assert.doesNotMatch(
    s,
    /CREATE DATABASE|DROP DATABASE|resume_drop\(|\.create\(|\.drop\(|INSERT INTO|UPDATE intelligence/,
  );
});
test('backend reconstruction is explicit owned read-only SQLite, never a PostgreSQL claim', async () => {
  const s = await fs.readFile('qa/vex014c_backend_check.py', 'utf8');
  for (const value of [
    'mode=ro',
    'VEX014C_SQLITE_SYNTHETIC',
    'test_concurrent_quote_update',
    'NOT_POSTGRESQL_OR_REAL_AUTH',
    'TemporaryDirectory',
  ])
    assert.ok(s.includes(value), value);
  assert.doesNotMatch(s, /QA_DATABASE_ADMIN_URL|psycopg\.connect|postgresql:\/\//);
});
test('history UI preserves explicit recompute and no automatic latest or approval', async () => {
  const s = await fs.readFile(
    'apps/web/src/app/intelligence/sourcing-workspace.component.ts',
    'utf8',
  );
  for (const value of [
    'Frozen saved comparison',
    'Save reviewed comparison',
    'Recompute as a new comparison',
    'saved.recompute_of !== request.recompute_of',
    'Freshness is checked when this snapshot is read',
    'No other Product or version was substituted',
  ])
    assert.ok(s.includes(value), value);
});

test('persisted browser uses real auth and API proxy without fixture responses or trace secrets', async () => {
  const s = await fs.readFile('qa/vex014c-persisted-browser.mjs', 'utf8');
  for (const value of [
    '#email',
    '#password',
    'auth/logout',
    'auth/me',
    'browser-expected-snapshots.json',
    'NON_QA_ORIGIN_BLOCKED',
    'web_endpoint_absent',
  ])
    assert.ok(s.includes(value), value);
  assert.doesNotMatch(
    s,
    /route\.fulfill|storageState|makeFixture|tracing\.start|QA_DATABASE_ADMIN_URL/,
  );
});
test('persisted retry controller creates only one lifecycle and emits sanitized bounded attempts', async () => {
  const s = await fs.readFile('qa/vex014c-replay-controller.mjs', 'utf8');
  for (const value of [
    'range(1,4)',
    'RETRY_SAME_DATABASE',
    'raw_output_persisted',
    'SANITIZED_REPLAY_FAILURE',
    'approval-used-',
  ])
    assert.ok(s.includes(value), value);
  assert.equal((s.match(/    run\(\)/g) || []).length, 1);
  assert.match(s, /fs\.open\(useFile,\s*'wx'\)/);
  assert.doesNotMatch(s, /resume_drop|DROP DATABASE|CREATE DATABASE|writeFile\([^\n]*stderr/);
});
test('fresh intended preflight is mandatory before the one-use lifecycle claim', async () => {
  const source = await fs.readFile('qa/vex014c-replay-controller.mjs', 'utf8');
  for (const value of [
    'FRESH_PREFLIGHT_REQUIRED',
    'PREFLIGHT_NOT_PASSED_OR_STALE',
    'source_sha256',
    'preflight.approval_reference !== approval',
  ])
    assert.ok(source.includes(value), value);
  assert.ok(source.indexOf('FRESH_PREFLIGHT_REQUIRED') < source.indexOf("fs.open(useFile, 'wx')"));
});
test('preflight uses exact test-source Python environment and shared desktop/mobile context options', async () => {
  const preflight = await fs.readFile('qa/vex014c-chrome-preflight.mjs', 'utf8');
  const browser = await fs.readFile('qa/vex014c-persisted-browser.mjs', 'utf8');
  assert.ok(
    preflight.includes('ast.DictComp') &&
      preflight.includes('apps/api/tests/test_vex014_durable_postgres.py'),
  );
  assert.match(browser, /newContext\(browserOptions\(width\)\)/);
  assert.ok(browser.includes('PREFLIGHT_PROOF_ALREADY_EXISTS'));
  assert.ok(browser.includes('observed_touch'));
});
