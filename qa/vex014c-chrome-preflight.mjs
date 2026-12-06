// Non-database differential reproduction of the Windows browser environment issue.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
if (process.argv[2] === '--intended') {
  const nonce = crypto.randomBytes(8).toString('hex');
  const out = path.resolve('tmp/qa-vex014c-preflight', nonce);
  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.mkdir(out);
  const code = String.raw`
import os,sys,ast,subprocess,json
from pathlib import Path
tree=ast.parse(Path('apps/api/tests/test_vex014_durable_postgres.py').read_text())
keys=None
for node in ast.walk(tree):
    if isinstance(node,ast.DictComp) and isinstance(node.generators[0].iter,ast.List):
        values=[x.value for x in node.generators[0].iter.elts if isinstance(x,ast.Constant)]
        if 'SystemRoot' in values and 'LOCALAPPDATA' in values: keys=values
assert keys is not None
env={key:os.environ[key] for key in keys if key in os.environ}
r=subprocess.run([sys.argv[1],'qa/vex014c-persisted-browser.mjs',sys.argv[2],'57346','--launch-only-corrected',sys.argv[3]],env=env,capture_output=True,text=True,timeout=90)
print(json.dumps({'exit_code':r.returncode,'environment_key_names':keys,'raw_output_persisted':False}))
sys.exit(r.returncode)
`;
  const child = spawnSync(
    path.resolve('apps/api/.venv/Scripts/python.exe'),
    [
      '-I',
      '-c',
      code,
      process.execPath,
      path.resolve(process.argv[3] || 'tmp/qa-vex014c-postgres/db1618d9f9556c55'),
      out,
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 105000 },
  );
  let details = {},
    report = {};
  try {
    details = JSON.parse(child.stdout);
    report = JSON.parse(await fs.readFile(path.join(out, 'launch-only-corrected.json'), 'utf8'));
  } catch {}
  const pass =
    child.status === 0 &&
    report.status === 'LAUNCH_ONLY_PASS_NO_DATABASE_REQUESTS' &&
    report.launch_contexts?.length === 2 &&
    report.launch_contexts.every((x) => x.status === 'PASS') &&
    report.cleanup?.web_endpoint_absent;
  const proof = {
    status: pass ? 'PASS' : 'FAIL',
    scope: 'PYTHON_NODE_CHROME_DESKTOP_MOBILE_NO_DATABASE',
    approval_reference: process.env.QA_VEX014C_APPROVAL_REFERENCE,
    created_at: new Date().toISOString(),
    python_environment_from: 'apps/api/tests/test_vex014_durable_postgres.py',
    source_sha256: crypto
      .createHash('sha256')
      .update(await fs.readFile('apps/api/tests/test_vex014_durable_postgres.py'))
      .digest('hex'),
    details,
    contexts: report.launch_contexts || [],
    browser: report.browser,
    cleanup: report.cleanup,
    application_requests: report.network?.length || 0,
  };
  const file = path.join(out, 'preflight-proof.json');
  await fs.writeFile(file, JSON.stringify(proof, null, 2));
  console.log(
    JSON.stringify({
      status: proof.status,
      file,
      contexts: proof.contexts,
      browser: proof.browser,
    }),
  );
  if (!pass) process.exitCode = 1;
} else if (process.argv[2] === '--python') {
  const code = String.raw`
import os,sys,json,subprocess
base=['SystemRoot','TEMP','TMP','PATH']
for name,keys in [('original',base),('corrected',base+['LOCALAPPDATA','PROGRAMFILES','PROGRAMFILES(X86)','USERPROFILE','APPDATA'])]:
    env={k:os.environ[k] for k in keys if k in os.environ}
    result=subprocess.run([sys.argv[1],'qa/vex014c-persisted-browser.mjs',sys.argv[2],'57346','--launch-only-'+name],env=env,capture_output=True,text=True,timeout=45)
    try: proof=json.loads(result.stdout)
    except Exception: proof={'status':'FAIL','classification':'SAFE_RESULT_UNAVAILABLE'}
    print(json.dumps({'name':name,'nested_Python':True,**proof}))
`;
  const child = spawnSync(
    path.resolve('apps/api/.venv/Scripts/python.exe'),
    ['-I', '-c', code, process.execPath, path.resolve(process.argv[3])],
    { encoding: 'utf8', windowsHide: true, timeout: 120000 },
  );
  process.stdout.write(child.stdout || '');
  if (child.status !== 0) {
    console.log(JSON.stringify({ status: 'FAIL', classification: 'NESTED_PREFLIGHT_FAILED' }));
    process.exitCode = 1;
  }
} else if (process.argv[2] === '--child') {
  try {
    const { chromium } = await import('@playwright/test');
    const browser = await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
    });
    console.log(
      JSON.stringify({ status: 'PASS', browser: browser.version(), database_access: false }),
    );
    await browser.close();
  } catch (e) {
    console.log(
      JSON.stringify({
        status: 'FAIL',
        classification: /distribution.*not found|executable.*exist/i.test(e.message)
          ? 'CHROME_INSTALL_DISCOVERY_FAILED'
          : 'CHROME_LAUNCH_FAILED',
        raw_error_persisted: false,
        database_access: false,
      }),
    );
    process.exitCode = 1;
  }
} else {
  const base = ['SystemRoot', 'TEMP', 'TMP', 'PATH'];
  const fixed = [
    ...base,
    'LOCALAPPDATA',
    'PROGRAMFILES',
    'PROGRAMFILES(X86)',
    'USERPROFILE',
    'APPDATA',
  ];
  for (const [name, keys] of [
    ['original', base],
    ['corrected', fixed],
  ]) {
    const env = Object.fromEntries(
      keys.filter((k) => process.env[k]).map((k) => [k, process.env[k]]),
    );
    const result = spawnSync(process.execPath, [import.meta.filename, '--child'], {
      env,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 45000,
    });
    let proof;
    try {
      proof = JSON.parse(result.stdout);
    } catch {
      proof = { status: 'FAIL', classification: 'CHILD_RESULT_UNAVAILABLE' };
    }
    console.log(JSON.stringify({ name, ...proof }));
    if (name === 'corrected' && result.status !== 0) process.exitCode = 1;
  }
}
