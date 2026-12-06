// Exactly one authorized lifecycle. Protected QA environment loaded by PowerShell.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
const approval = process.env.QA_VEX014C_APPROVAL_REFERENCE || '';
if (
  !process.env.QA_DATABASE_ADMIN_URL ||
  !process.env.QA_POSTGRES_INSTANCE_MANIFEST ||
  !/^owner-message:[A-Za-z0-9_-]{4,80}$/.test(approval) ||
  /REPLACE|PENDING|MISSING/i.test(approval)
)
  throw Error('EXPLICIT_PROTECTED_REPLAY_GRANT_REQUIRED');
await fs.access('tmp/qa-vex014c-build/browser/index.html');
const preflightFile = path.resolve(process.env.QA_VEX014C_PREFLIGHT_PROOF || '');
const preflightDir = path.dirname(preflightFile),
  preflightNonce = path.basename(preflightDir);
if (
  !/^[a-f0-9]{16}$/.test(preflightNonce) ||
  preflightFile !== path.resolve('tmp/qa-vex014c-preflight', preflightNonce, 'preflight-proof.json')
)
  throw Error('FRESH_PREFLIGHT_REQUIRED');
const preflight = JSON.parse(await fs.readFile(preflightFile, 'utf8'));
if (
  preflight.status !== 'PASS' ||
  preflight.approval_reference !== approval ||
  preflight.scope !== 'PYTHON_NODE_CHROME_DESKTOP_MOBILE_NO_DATABASE' ||
  Date.now() - Date.parse(preflight.created_at) > 3600000 ||
  preflight.source_sha256 !==
    crypto
      .createHash('sha256')
      .update(await fs.readFile('apps/api/tests/test_vex014_durable_postgres.py'))
      .digest('hex') ||
  preflight.contexts.length !== 2 ||
  !preflight.contexts.every((x) => x.status === 'PASS')
)
  throw Error('PREFLIGHT_NOT_PASSED_OR_STALE');
// An actual new owner grant is required; a reference is not authorization.
// Claim one use before provisioning. Never retry a closed lifecycle as a new DB.
const useFile = path.resolve(
  'tmp/qa-vex014c-evidence',
  'approval-used-' + approval.slice('owner-message:'.length) + '.json',
);
await fs.mkdir(path.dirname(useFile), { recursive: true });
const use = await fs.open(useFile, 'wx');
await use.writeFile(
  JSON.stringify({ approval_reference: approval, consumed: true, controller_pid: process.pid }),
);
await use.close();
const token = crypto.randomBytes(8).toString('hex'),
  folder = path.resolve('tmp/qa-vex014c-postgres', token);
const bind = net.createServer();
await new Promise((r) => bind.listen(0, '127.0.0.1', r));
const port = bind.address().port;
await new Promise((r) => bind.close(r));
const meta = path.resolve(`tmp/qa-vex014c-evidence/replay-controller-${token}.json`);
const state = {
  token,
  folder,
  meta,
  controller_pid: process.pid,
  child_pid: null,
  status: 'STARTING',
  database_lifecycles_authorized: 1,
  approval_reference: approval,
  preflight: preflightFile,
};
const dockerBefore = spawnSync(
  'docker',
  ['ps', '-a', '--format', '{{.ID}} {{.Names}} {{.State}}'],
  { encoding: 'utf8', windowsHide: true },
);
if (dockerBefore.status !== 0) throw Error('DOCKER_INVENTORY_UNAVAILABLE');
state.docker_before = dockerBefore.stdout.trim().split(/\r?\n/).sort();
await fs.mkdir(path.dirname(meta), { recursive: true });
await fs.writeFile(meta, JSON.stringify(state, null, 2));
const code = String.raw`
import sys, os, io, json, time, traceback, importlib, xml.etree.ElementTree as ET
from pathlib import Path
folder=Path(sys.argv[sys.argv.index('--output')+1])
channel=sys.stdout
def signal(event, **data):
    channel.write(json.dumps({'event':event,**data})+'\n');channel.flush()
try:
    import pytest
    original=pytest.main
    def bounded(args):
        clean=[arg for arg in args if not arg.startswith('--junitxml=')]
        for attempt in range(1,4):
            os.environ['QA_VEX014C_ATTEMPT']=str(attempt)
            if attempt>1:
                for name in ['browser-expected-snapshots.json','persisted-browser-report.json','postgres-replay-results.json','owned-http-cleanup.json']:
                    source=folder/name
                    if source.exists(): source.unlink()
            reports=[]
            class SafeReports:
                @pytest.hookimpl
                def pytest_runtest_logreport(self, report):
                    if report.when=='call' or report.failed:
                        location=getattr(report,'location',('',0,''))
                        crash=getattr(report.longrepr,'reprcrash',None)
                        reports.append({'test':report.nodeid.split('::')[-1], 'when':report.when,'outcome':report.outcome,'source':Path(getattr(crash,'path',location[0])).name,'line':getattr(crash,'lineno',location[1]+1)})
            if attempt>1:
                sys.modules.pop('test_vex014_durable_postgres',None)
                importlib.invalidate_caches()
            # Do not persist pytest SQL errors/locals, auth cookies or credentials.
            with io.StringIO() as capture:
                from contextlib import redirect_stdout,redirect_stderr
                with redirect_stdout(capture),redirect_stderr(capture):
                    result=original(clean+['--tb=no','-rN','-q','--assert=plain','-p','no:cacheprovider'],plugins=[SafeReports()])
            record={'attempt':attempt,'exit_code':int(result),'tests':reports,'raw_output_persisted':False}
            (folder/f'attempt-{attempt}.json').write_text(json.dumps(record,indent=2))
            suite=ET.Element('testsuite',tests=str(len(reports)),failures=str(sum(r['outcome']=='failed' for r in reports)))
            for report in reports:
                case=ET.SubElement(suite,'testcase',name=report['test'])
                if report['outcome']=='failed': ET.SubElement(case,'failure',message='SANITIZED_REPLAY_FAILURE').text=json.dumps(report)
            ET.ElementTree(suite).write(folder/f'backend-attempt-{attempt}.xml',encoding='utf-8')
            # Preserve every owned attempt artifact before any deliberate same-DB retry.
            for name in ['fixture-ids.json','readback-proof.json','persisted-browser-report.json','postgres-replay-results.json','browser-expected-snapshots.json','owned-http-cleanup.json']:
                source=folder/name
                if source.exists(): (folder/(f'attempt-{attempt}-'+name)).write_bytes(source.read_bytes())
            signal('ATTEMPT_COMPLETE',attempt=attempt,exit_code=int(result),reports=reports)
            if result==0 or attempt==3: return result
            signal('AWAIT_SAME_DATABASE_RETRY',attempt=attempt,token=folder.name)
            deadline=time.monotonic()+1800
            request=folder/f'retry-{attempt}.request'
            while time.monotonic()<deadline and not request.exists() and not (folder/'stop.request').exists(): time.sleep(0.5)
            if not request.exists(): return result
            command=json.loads(request.read_text())
            assert command=={'action':'RETRY_SAME_DATABASE','token':folder.name}
        return result
    pytest.main=bounded
    from qa.fixture_server import run
    run()
except SystemExit:
    raise
except Exception as error:
    if folder.is_dir():
        (folder/'controller-failure.json').write_text(json.dumps({'exception_type':type(error).__name__,'frames':[{'file':Path(f.filename).name,'line':f.lineno,'function':f.name} for f in traceback.extract_tb(error.__traceback__)]}))
    signal('CONTROLLER_FAILURE',exception_type=type(error).__name__)
    sys.exit(1)
`;
const child = spawn(
  process.env.QA_PYTHON || path.resolve('apps/api/.venv/Scripts/python.exe'),
  [
    '-c',
    code,
    '--port',
    String(port),
    '--output',
    folder,
    '--token',
    token,
    '--migrate',
    '--pytest',
    'test_vex014_durable_postgres.py',
  ],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      QA_PHASE: 'VEX014C',
      QA_ORIGIN: 'http://127.0.0.1:4200',
      PYTHONPATH: [process.cwd(), path.resolve('apps/api')].join(path.delimiter),
    },
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);
state.child_pid = child.pid;
state.status = 'RUNNING';
await fs.writeFile(meta, JSON.stringify(state, null, 2));
console.log(JSON.stringify(state));
let pending = '';
child.stdout.on('data', (d) => {
  pending += d.toString();
  const lines = pending.split(/\r?\n/);
  pending = lines.pop();
  for (const line of lines) {
    try {
      const x = JSON.parse(line);
      if (['ATTEMPT_COMPLETE', 'AWAIT_SAME_DATABASE_RETRY', 'CONTROLLER_FAILURE'].includes(x.event))
        console.log(JSON.stringify(x));
    } catch {}
  }
});
child.stderr.on('data', () => {});
const exit = await new Promise((resolve) => {
  child.once('error', () => resolve(-1));
  child.once('close', resolve);
});
state.status = exit === 0 ? 'CHILD_COMPLETE' : 'CHILD_FAILED';
state.exit_code = exit;
state.child_closed = true;
await fs.writeFile(meta, JSON.stringify(state, null, 2));
console.log(JSON.stringify(state));
if (exit !== 0) process.exitCode = 1;
