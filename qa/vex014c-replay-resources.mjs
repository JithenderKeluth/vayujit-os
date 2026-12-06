// Read-only independent verification of the completed task-owned resources.
import fs from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
const folder = path.resolve(process.argv[2] || ''),
  token = path.basename(folder);
if (!/^[a-f0-9]{16}$/.test(token) || folder !== path.resolve('tmp/qa-vex014c-postgres', token))
  throw Error('EXACT_SCOPE_REQUIRED');
const meta = JSON.parse(
  await fs.readFile(
    path.resolve('tmp/qa-vex014c-evidence', `replay-controller-${token}.json`),
    'utf8',
  ),
);
const absent = JSON.parse(await fs.readFile(path.join(folder, 'absent-proof.json'), 'utf8'));
const http = JSON.parse(await fs.readFile(path.join(folder, 'owned-http-cleanup.json'), 'utf8'));
const browser = JSON.parse(
  await fs.readFile(path.join(folder, 'persisted-browser-report.json'), 'utf8'),
);
if (
  meta.token !== token ||
  meta.folder !== folder ||
  absent.database !== `vayujit_qa${token}_test` ||
  absent.instance_id !== '389b97d2-a4cd-4d9b-972e-6bb2bf5785eb'
)
  throw Error('RESOURCE_PROOF_IDENTITY_MISMATCH');
function absentPid(pid) {
  if (!Number.isInteger(pid) || pid < 1) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (e) {
    return e.code === 'ESRCH';
  }
}
async function absentPort(port) {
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
const ports = new Set([http.api_port, browser.cleanup.web_port]);
for (const name of ['launch-only-original.json', 'launch-only-corrected.json']) {
  try {
    const r = JSON.parse(await fs.readFile(path.join(folder, name), 'utf8'));
    ports.add(r.cleanup.web_port);
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}
for (const name of await fs.readdir(folder)) {
  if (/^attempt-[1-3]-(owned-http-cleanup|persisted-browser-report)\.json$/.test(name)) {
    const r = JSON.parse(await fs.readFile(path.join(folder, name), 'utf8'));
    if (r.api_port) ports.add(r.api_port);
    if (r.cleanup?.web_port) ports.add(r.cleanup.web_port);
    if (r.thread_stopped === false || r.cleanup?.proxy_closed === false)
      throw Error('ATTEMPT_RESOURCE_NOT_CLOSED');
  }
}
const endpoints = [];
const preflightRoot = path.resolve('tmp/qa-vex014c-preflight');
if (meta.preflight && meta.approval_reference) {
  for (const entry of await fs.readdir(preflightRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[a-f0-9]{16}$/.test(entry.name)) continue;
    try {
      const p = JSON.parse(
        await fs.readFile(path.join(preflightRoot, entry.name, 'preflight-proof.json'), 'utf8'),
      );
      if (p.approval_reference === meta.approval_reference && Number.isInteger(p.cleanup?.web_port))
        ports.add(p.cleanup.web_port);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
}
for (const port of ports) endpoints.push({ port, absent: await absentPort(port) });
const docker = spawnSync('docker', ['ps', '-a', '--format', '{{.ID}} {{.Names}} {{.State}}'], {
  encoding: 'utf8',
  windowsHide: true,
});
const before = [
  'a06480a4e711 vayujit-qa-postgres running',
  'aca91abfaa74 nervous_archimedes exited',
  'a5d5139c1500 jovial_buck exited',
  'c2546bd53299 sharp_wiles exited',
  'a8c1bc2f8a44 affectionate_blackburn exited',
  'b9c42e87be37 sad_edison exited',
  'aa1081e65f3a musing_diffie exited',
  '4cbd965a4311 interesting_wing exited',
  'db73bf19abf3 vigilant_antonelli exited',
  'b28d7a4ef65e happy_lederberg exited',
  '9082e894b5af infrastructure-postgres-1 running',
];
const current = docker.stdout.trim().split(/\r?\n/).sort();
const dockerPreserved =
  docker.status === 0 &&
  JSON.stringify(current) === JSON.stringify((meta.docker_before || before).sort());
const proof = {
  token,
  database_absent:
    absent.database_absent === true &&
    absent.active_sessions === 0 &&
    absent.lifecycle === 'DROPPED',
  controller_absent: absentPid(meta.controller_pid),
  child_absent: absentPid(meta.child_pid),
  http_thread_stopped: http.thread_stopped,
  owned_endpoints: endpoints,
  docker_id_name_state_inventory_unchanged: dockerPreserved,
  docker_scope: 'ID/NAME/STATE ONLY; not an independent inspection of unrelated contents',
  no_process_signals: true,
};
proof.status =
  proof.database_absent &&
  proof.controller_absent &&
  proof.child_absent &&
  proof.http_thread_stopped &&
  endpoints.every((x) => x.absent) &&
  dockerPreserved
    ? 'PASS'
    : 'CLEANUP_BLOCKED';
await fs.writeFile(path.join(folder, 'resources-proof.json'), JSON.stringify(proof, null, 2));
console.log(JSON.stringify(proof));
if (proof.status !== 'PASS') process.exitCode = 1;
