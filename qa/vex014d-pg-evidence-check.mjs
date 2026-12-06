// Offline reconciliation only. Never loads protected configuration or contacts a database.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {
  exactFolder,
  sourceHashes,
  buildHashes,
  validateProof,
  scaledTotal,
} from './vex014d-pg-profile.mjs';
if (process.argv[2] === '--docs') {
  const files = [
    'vex-014-economic-postgres-replay.json',
    'vex-014-economic-postgres-preparation.json',
    'vex-014-economic-linkage-results.json',
    'backlog.json',
  ];
  const records = await Promise.all(
    files.map(async (file) =>
      JSON.parse(await fs.readFile(path.join('docs/product-extension', file))),
    ),
  );
  const baselineHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(records[3].items))
    .digest('hex');
  assert.equal(baselineHash, records[3].baseline_preservation.items_canonical_JSON_SHA256);
  const groups = records[0].assertions.filter((row) => /^D-PG-0[1-6]$/.test(row.id));
  assert.equal(groups.length, 11);
  const counts = Object.fromEntries(
    ['PASS', 'FAIL', 'NOT EXECUTED'].map((status) => [
      status,
      groups.filter((row) => row.status === status).length,
    ]),
  );
  assert.deepEqual(counts, { PASS: 3, FAIL: 1, 'NOT EXECUTED': 7 });
  for (const file of records[0].source_changes) await fs.access(file);
  const result = {
    status: 'PASS',
    JSON_documents: files.length,
    baseline_count: records[3].items.length,
    baseline_hash: baselineHash,
    planned_browser_group_statuses: counts,
    source_paths_exist: true,
    database_operations: 0,
    credential_loading: false,
  };
  await fs.writeFile(
    'tmp/qa-vex014d-pg-evidence/execution-docs-check.json',
    JSON.stringify(result, null, 2),
    { flag: 'wx' },
  );
  console.log(JSON.stringify(result));
  process.exit(0);
}
const { folder, token } = exactFolder(process.argv[2]);
const read = async (file) => JSON.parse(await fs.readFile(file));
const session = await read(path.join(folder, 'session.json'));
const controller = await read(path.join(folder, 'controller-results.json'));
const resources = await read(path.join(folder, 'resources-proof.json'));
const sources = await sourceHashes();
const unchanged = Object.keys(session.source_hashes).filter(
  (f) =>
    f.startsWith('apps/') ||
    [
      'qa/fixture_server.py',
      'qa/network_guard.py',
      'qa/postgres_instance.py',
      'qa/persisted-handoff-profile.mjs',
    ].includes(f),
);
for (const f of unchanged) assert.equal(sources[f], session.source_hashes[f], f);
const backlog = await read('docs/product-extension/backlog.json');
const baseline = crypto.createHash('sha256').update(JSON.stringify(backlog.items)).digest('hex');
assert.equal(backlog.items.length, 52);
assert.equal(baseline, '73cf8755f1df7e54f977b9e7af485d11808104554310c902623d56d91b0a1909');
const proof = await read('tmp/qa-vex014d-pg-preflight/5c708cd070514d85/preflight-proof.json');
validateProof(proof, session.approval_reference, sources, await buildHashes());
assert.equal(resources.status, 'PASS');
assert.equal(controller.cleanup, 'PASS');
assert.equal(controller.replay, 'FAIL');
const attempts = [];
let secretMatches = 0;
const secretPattern =
  /postgresql(?:\+\w+)?:\/\/[^\s/@:]+:[^\s/@]+@|AGE-SECRET-KEY-|"(?:password|password_confirmation)"\s*:\s*"/;
async function scan(dir) {
  for (const f of await fs.readdir(dir, { withFileTypes: true })) {
    const target = path.join(dir, f.name);
    if (f.isSymbolicLink()) throw Error('EVIDENCE_LINK_DENIED');
    if (f.isDirectory()) await scan(target);
    else if (f.name.endsWith('.json') && f.name !== 'openapi.json') {
      if (secretPattern.test(await fs.readFile(target, 'utf8'))) secretMatches++;
    }
  }
}
await scan(folder);
assert.equal(secretMatches, 0);
for (let i = 1; i <= 3; i++) {
  const r = await read(path.join(folder, `attempt-${i}`, 'persisted-browser-report.json'));
  attempts.push({
    attempt: i,
    status: r.status,
    passed: r.checks.filter((x) => x.status === 'PASS').length,
    failed: r.checks.filter((x) => x.status === 'FAIL').length,
    axe: r.axe.length,
  });
}
const expected = await read(path.join(folder, 'browser-expected-linkage.json'));
assert.deepEqual(
  expected.calculations.map((x) => x.exact_amounts.total_included_cost),
  [scaledTotal('9.25000001', 100), scaledTotal('9.25000001', 100), scaledTotal('14.0001', 100)],
);
const tests = {};
for (const [name, file] of Object.entries({
  focused: 'execution-unit-final.xml',
  all_Node: 'execution-all-node.xml',
})) {
  const xml = await fs.readFile(path.join('tmp/qa-vex014d-pg-evidence', file), 'utf8');
  tests[name] = {
    tests: (xml.match(/<testcase /g) || []).length,
    failures: (xml.match(/<failure[ >]/g) || []).length,
    skipped: (xml.match(/<skipped[ />]/g) || []).length,
  };
  assert.equal(tests[name].failures, 0);
}
const result = {
  status: 'PASS',
  scope: 'OFFLINE_EVIDENCE_RECONCILIATION_NOT_POSTGRESQL_DURABILITY_PASS',
  token,
  original_candidates: 52,
  baseline_hash: baseline,
  application_and_guard_sources_unchanged: unchanged,
  attempts,
  tests,
  post_cleanup_preflight_current: true,
  cleanup: 'PASS',
  overall_replay: 'FAIL',
  saved_API_Decimal_values_match_oracle: true,
  independent_SQL_Decimal_agreement: 'NOT EXECUTED',
  credential_pattern_matches: secretMatches,
  secret_scan_scope: 'JSON evidence patterns only; no private configuration loaded',
};
await fs.writeFile(path.join(folder, 'execution-quality.json'), JSON.stringify(result, null, 2), {
  flag: 'wx',
});
console.log(JSON.stringify(result));
