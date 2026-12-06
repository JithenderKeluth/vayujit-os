// After controller exit only: independent absence and owned listener/process checks. No signals.
import fs from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { exactFolder, INSTANCE, PURPOSE } from './vex014d-pg-profile.mjs';
const { folder, token } = exactFolder(process.argv[2]);
const session = JSON.parse(await fs.readFile(path.join(folder, 'session.json'))),
  state = JSON.parse(await fs.readFile(path.join(folder, 'controller-results.json')));
if (
  session.token !== token ||
  session.purpose !== PURPOSE ||
  session.instance_id !== INSTANCE ||
  state.token !== token ||
  state.folder !== folder
)
  throw Error('EXACT_D_RESOURCES_REQUIRED');
const r = spawnSync(process.execPath, ['qa/vex014d-pg-probe.mjs', 'final-absent', folder], {
  env: process.env,
  encoding: 'utf8',
  windowsHide: true,
  timeout: 75000,
});
const absentPid = (pid) => {
  if (!Number.isInteger(pid) || pid < 1) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (e) {
    return e.code === 'ESRCH';
  }
};
async function absentPort(port) {
  if (!Number.isInteger(port)) return false;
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
let browser = {};
try {
  browser = JSON.parse(await fs.readFile(path.join(folder, 'persisted-browser-report.json')));
} catch {}
const proof = {
  token,
  database_absence_probe_passed: r.status === 0,
  controller_absent: absentPid(state.controller_pid),
  child_absent: absentPid(state.child_pid),
  api_endpoint_absent: await absentPort(state.api_port),
  web_endpoint_absent: await absentPort(browser.cleanup?.web_port),
  browser_closed: browser.cleanup?.browser_closed === true,
  no_process_signals: true,
  no_recovery: true,
};
proof.status = Object.entries(proof)
  .filter(([k]) => !['token', 'status'].includes(k))
  .every(([, v]) => v === true)
  ? 'PASS'
  : 'CLEANUP BLOCKED';
await fs.writeFile(path.join(folder, 'resources-proof.json'), JSON.stringify(proof, null, 2), {
  flag: 'wx',
});
console.log(JSON.stringify(proof));
if (proof.status !== 'PASS') process.exitCode = 1;
