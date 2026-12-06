// Execute only AFTER a new explicit owner grant. A reference is not authorization.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import {
  OS_KEYS,
  INSTANCE,
  PURPOSE,
  bootstrap,
  browserLauncher,
  validReference,
  validateProof,
  sourceHashes,
  buildHashes,
  exactFolder,
} from './vex014d-pg-profile.mjs';
const reference = process.env.QA_VEX014D_APPROVAL_REFERENCE;
if (
  !validReference(reference) ||
  !process.env.QA_DATABASE_ADMIN_URL ||
  !process.env.QA_POSTGRES_INSTANCE_MANIFEST
)
  throw Error('NEW_EXPLICIT_D_OWNER_GRANT_AND_PROTECTED_ENV_REQUIRED');
const proofFile = path.resolve(process.env.QA_VEX014D_PREFLIGHT_PROOF || '');
exactFolder(path.dirname(proofFile), 'preflight');
if (path.basename(proofFile) !== 'preflight-proof.json')
  throw Error('EXACT_PREFLIGHT_PROOF_REQUIRED');
validateProof(
  JSON.parse(await fs.readFile(proofFile)),
  reference,
  await sourceHashes(),
  await buildHashes(),
);
const evidence = path.resolve('tmp/qa-vex014d-pg-evidence');
await fs.mkdir(evidence, { recursive: true });
const use = await fs.open(
  path.join(evidence, 'approval-used-' + reference.slice('owner-message:'.length) + '.json'),
  'wx',
);
await use.writeFile(JSON.stringify({ approval_reference: reference, consumed: true }));
await use.close();
const token = crypto.randomBytes(8).toString('hex'),
  folder = path.resolve('tmp/qa-vex014d-pg-postgres', token);
await fs.mkdir(path.dirname(folder), { recursive: true });
await fs.mkdir(folder);
for (const f of [evidence, path.dirname(folder), folder])
  if ((await fs.lstat(f)).isSymbolicLink()) throw Error('D_EVIDENCE_LINK_DENIED');
const bind = net.createServer();
await new Promise((r) => bind.listen(0, '127.0.0.1', r));
const port = bind.address().port;
await new Promise((r) => bind.close(r));
const session = {
  purpose: PURPOSE,
  token,
  instance_id: INSTANCE,
  approval_reference: reference,
  api_port: port,
  preflight: proofFile,
  source_hashes: await sourceHashes(),
  schema: 'PENDING_ACTUAL_ALEMBIC_PROBE',
};
await fs.writeFile(path.join(folder, 'session.json'), JSON.stringify(session, null, 2), {
  flag: 'wx',
});
const python = process.env.QA_PYTHON || path.resolve('apps/api/.venv/Scripts/python.exe');
const osEnv = Object.fromEntries(
  OS_KEYS.filter((k) => process.env[k]).map((k) => [k, process.env[k]]),
);
const qaEnv = {
  ...osEnv,
  QA_DATABASE_ADMIN_URL: process.env.QA_DATABASE_ADMIN_URL,
  QA_POSTGRES_INSTANCE_MANIFEST: process.env.QA_POSTGRES_INSTANCE_MANIFEST,
  QA_PYTHON: python,
  QA_VEX014D_APPROVAL_REFERENCE: reference,
  PYTHONPATH: [process.cwd(), path.resolve('apps/api')].join(path.delimiter),
  QA_PHASE: 'HANDOFF',
  QA_ORIGIN: 'http://127.0.0.1:4200',
  QA_DATABASE_DROP_TIMEOUT_MS: '15000',
};
const state = {
  status: 'RUNNING',
  token,
  folder,
  controller_pid: process.pid,
  api_port: port,
  lifecycles_authorized: 1,
  raw_output_persisted: false,
};
const before = spawnSync('docker', ['ps', '-a', '--format', '{{.ID}} {{.Names}} {{.State}}'], {
  encoding: 'utf8',
  windowsHide: true,
});
if (before.status !== 0) throw Error('READONLY_DOCKER_INVENTORY_REQUIRED');
state.docker_before = before.stdout.trim().split(/\r?\n/).sort();
const child = spawn(
  python,
  ['-c', bootstrap(), '--port', String(port), '--output', folder, '--token', token, '--migrate'],
  { env: qaEnv, cwd: process.cwd(), windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] },
);
state.child_pid = child.pid;
const closed = new Promise((resolve) => {
  child.once('error', () => resolve(-1));
  child.once('close', resolve);
});
const persist = () =>
  fs.writeFile(path.join(folder, 'controller-results.json'), JSON.stringify(state, null, 2));
await persist();
console.log(JSON.stringify({ status: 'RUNNING', token, folder, raw_output_persisted: false }));
function probe(mode) {
  return spawnSync(process.execPath, ['qa/vex014d-pg-probe.mjs', mode, folder], {
    env: qaEnv,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 75000,
  });
}
async function absent(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port });
    s.on('connect', () => {
      s.destroy();
      resolve(false);
    });
    s.on('error', (e) => resolve(e.code === 'ECONNREFUSED'));
    s.setTimeout(1500, () => {
      s.destroy();
      resolve(false);
    });
  });
}
try {
  let ready = false;
  for (let i = 0; i < 240; i++) {
    if (child.exitCode !== null) throw Error('GUARDED_FIXTURE_EXITED');
    try {
      const r = await fetch(`http://127.0.0.1:${port}/__qa/witness`);
      const b = await r.json();
      if (b.token === token && b.disposable === true) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) throw Error('GUARDED_FIXTURE_NOT_READY');
  if (probe('schema').status !== 0) throw Error('ACTUAL_HEAD_MARKER_OID_PROBE_FAILED');
  const browserEnv = {
    ...osEnv,
    QA_VEX014D_BROWSER_EMAIL: 'vex014d@example.com',
    QA_VEX014D_BROWSER_PASSWORD: 'Qa!' + crypto.randomBytes(24).toString('base64url') + 'aA1',
  };
  state.attempts = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    const r = spawnSync(
      python,
      ['-I', '-c', browserLauncher, process.execPath, '--replay', folder, String(port)],
      { env: browserEnv, encoding: 'utf8', windowsHide: true, timeout: 450000 },
    );
    state.browser_exit = r.status;
    state.attempts.push({ attempt, exit_code: r.status, source_hashes: await sourceHashes() });
    // Retain all successful and failed evidence; retry never creates another database.
    const archive = path.join(folder, `attempt-${attempt}`);
    await fs.mkdir(archive);
    for (const name of await fs.readdir(folder)) {
      if (
        /^(persisted-browser-report|browser-expected-linkage|fixture-ids)\.json$|^\d+-.+\.png$/.test(
          name,
        )
      )
        await fs.copyFile(path.join(folder, name), path.join(archive, name));
    }
    await persist();
    if (r.status === 0) break;
    if (attempt === 3) throw Error('REAL_AUTH_BROWSER_REPLAY_FAILED');
    state.awaiting_same_database_retry = attempt;
    await persist();
    console.log(JSON.stringify({ status: 'AWAIT_SAME_DATABASE_RETRY', token, attempt }));
    const deadline = Date.now() + 1800000;
    const request = path.join(folder, `retry-${attempt}.request`);
    let command;
    while (Date.now() < deadline) {
      if (child.exitCode !== null) throw Error('GUARDED_FIXTURE_EXITED');
      if (
        await fs.access(path.join(folder, 'stop.request')).then(
          () => true,
          () => false,
        )
      )
        break;
      try {
        command = JSON.parse(await fs.readFile(request));
        break;
      } catch (e) {
        if (e.code !== 'ENOENT') throw Error('INVALID_SAME_DATABASE_RETRY_REQUEST');
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (JSON.stringify(command) !== JSON.stringify({ action: 'RETRY_SAME_DATABASE', token }))
      throw Error('REAL_AUTH_BROWSER_REPLAY_FAILED');
    for (const name of ['persisted-browser-report.json', 'browser-expected-linkage.json'])
      await fs.unlink(path.join(folder, name)).catch((e) => {
        if (e.code !== 'ENOENT') throw e;
      });
    delete state.awaiting_same_database_retry;
  }
  if (probe('readback').status !== 0) throw Error('INDEPENDENT_POSTGRESQL_AGREEMENT_FAILED');
  state.replay = 'PASS';
} catch (e) {
  state.replay = 'FAIL';
  state.safe_failure_code = /^[A-Z_]+$/.test(e.message) ? e.message : 'D_REPLAY_UNCLASSIFIED';
} finally {
  // Existing stdin shutdown -> uvicorn stop -> pool disposal -> signed non-FORCE drop.
  child.stdin.end();
  let timer;
  const exit = await Promise.race([
    closed,
    new Promise((resolve) => {
      timer = setTimeout(() => resolve('CLEANUP_TIMEOUT'), 90000);
    }),
  ]);
  clearTimeout(timer);
  state.child_exit = exit;
  let cleanup = false;
  try {
    const c = JSON.parse(await fs.readFile(path.join(folder, 'cleanup.json')));
    cleanup =
      exit === 0 &&
      c.status === 'PASS' &&
      c.signed_lifecycle === true &&
      c.database === `vayujit_qa${token}_test`;
  } catch {}
  state.cleanup = 'CLEANUP BLOCKED';
  if (exit !== 'CLEANUP_TIMEOUT' && probe('absent').status === 0 && cleanup) {
    let browserClosed = false,
      webAbsent = false;
    try {
      const b = JSON.parse(await fs.readFile(path.join(folder, 'persisted-browser-report.json')));
      browserClosed = b.cleanup.browser_closed === true;
      webAbsent =
        b.cleanup.web_endpoint_absent === true &&
        Number.isInteger(b.cleanup.web_port) &&
        (await absent(b.cleanup.web_port));
    } catch {}
    const after = spawnSync('docker', ['ps', '-a', '--format', '{{.ID}} {{.Names}} {{.State}}'], {
      encoding: 'utf8',
      windowsHide: true,
    });
    state.api_endpoint_absent = await absent(port);
    state.browser_closed = browserClosed;
    state.web_endpoint_absent = webAbsent;
    state.docker_inventory_unchanged =
      after.status === 0 &&
      JSON.stringify(after.stdout.trim().split(/\r?\n/).sort()) ===
        JSON.stringify(state.docker_before);
    if (state.api_endpoint_absent && browserClosed && webAbsent && state.docker_inventory_unchanged)
      state.cleanup = 'PASS';
  }
  state.status =
    state.replay === 'PASS' && state.cleanup === 'PASS'
      ? 'PASS'
      : state.cleanup !== 'PASS'
        ? 'CLEANUP BLOCKED'
        : 'FAIL';
  await persist();
  console.log(
    JSON.stringify({ status: state.status, replay: state.replay, cleanup: state.cleanup, token }),
  );
  if (state.status !== 'PASS') process.exitCode = 1;
}
