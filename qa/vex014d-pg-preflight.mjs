// Does not load protected config, attest, start a container or create a database.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  OS_KEYS,
  browserLauncher,
  sourceHashes,
  buildHashes,
  validReference,
} from './vex014d-pg-profile.mjs';
const folder = path.resolve('tmp/qa-vex014d-pg-preflight', crypto.randomBytes(8).toString('hex'));
await fs.mkdir(path.dirname(folder), { recursive: true });
await fs.mkdir(folder);
const r = spawnSync(
  path.resolve('apps/api/.venv/Scripts/python.exe'),
  ['-I', '-c', browserLauncher, process.execPath, '--launch-only', folder],
  {
    env: Object.fromEntries(OS_KEYS.filter((k) => process.env[k]).map((k) => [k, process.env[k]])),
    encoding: 'utf8',
    windowsHide: true,
    timeout: 105000,
  },
);
let launch;
try {
  launch = JSON.parse(await fs.readFile(path.join(folder, 'launch-proof.json')));
} catch {
  launch = { status: 'FAIL', safe_code: 'D_LAUNCH_REPORT_MISSING' };
}
const reference = process.env.QA_VEX014D_APPROVAL_REFERENCE;
const proof = {
  status:
    r.status === 0 &&
    launch.status === 'PASS' &&
    launch.contexts?.length === 2 &&
    launch.contexts.every((x) => x.status === 'PASS') &&
    launch.network.length === 0 &&
    launch.cleanup.web_endpoint_absent
      ? 'PASS'
      : 'FAIL',
  scope: 'PYTHON_NODE_CHROME_NO_APPLICATION_OR_DATABASE',
  approval_reference: validReference(reference) ? reference : null,
  lifecycle_authorization: 'NOT INFERRED FROM REFERENCE; EXPLICIT OWNER GRANT REQUIRED',
  created_at: new Date().toISOString(),
  source_hashes: await sourceHashes(),
  build_hashes: await buildHashes(),
  environment_key_names: OS_KEYS,
  contexts: launch.contexts || [],
  browser: launch.browser,
  cleanup: launch.cleanup,
  application_requests: launch.network?.length || 0,
  database_operations: 0,
  raw_output_persisted: false,
};
await fs.writeFile(path.join(folder, 'preflight-proof.json'), JSON.stringify(proof, null, 2), {
  flag: 'wx',
});
console.log(
  JSON.stringify({
    folder,
    status: proof.status,
    approval_reference: proof.approval_reference,
    contexts: proof.contexts,
    browser: proof.browser,
  }),
);
if (proof.status !== 'PASS') process.exitCode = 1;
