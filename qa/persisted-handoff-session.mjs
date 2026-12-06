import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { serve } from './server.mjs';
import { bootstrap, probe } from './persisted-handoff-profile.mjs';
import { cleanupWaitMs } from './safety.mjs';
import {
  goalBootstrap,
  goalProbe,
  goalPurpose,
  validGoalApprovalReference,
  validGoalSession,
} from './persisted-goal-guidance-profile.mjs';

const originalCommand = process.argv[2];
const goalProfile = originalCommand?.startsWith('goal-');
const command = goalProfile ? originalCommand.slice(5) : originalCommand;
if (
  goalProfile &&
  !['start', 'schema', 'baseline', 'readback', 'absent', 'stop', 'resources'].includes(command)
)
  throw Error('EXPLICIT_GOAL_COMMAND_REQUIRED');
if (
  goalProfile &&
  command === 'start' &&
  !validGoalApprovalReference(process.env.QA_GOAL_GUIDANCE_APPROVAL_REFERENCE)
) {
  throw Error('NEW_EXPLICIT_OWNER_LIFECYCLE_APPROVAL_REQUIRED');
}
async function goalFolder(value) {
  const root = path.resolve('tmp/qa-persisted-goal-guidance');
  const folder = path.resolve(value || '');
  const token = path.basename(folder);
  if (!/^[a-f0-9]{16}$/.test(token) || folder !== path.join(root, token))
    throw Error('GOAL_SESSION_PATH_DENIED');
  for (const p of [root, folder, path.join(folder, 'session.json')])
    if ((await fs.lstat(p)).isSymbolicLink()) throw Error('GOAL_SESSION_LINK_DENIED');
  const session = JSON.parse(await fs.readFile(path.join(folder, 'session.json'), 'utf8'));
  if (!validGoalSession(session) || session.token !== token)
    throw Error('ATTESTED_GOAL_SESSION_REQUIRED');
  return { folder, session };
}

if (goalProfile && ['stop', 'resources'].includes(command)) {
  const { folder, session } = await goalFolder(process.argv[3]);
  if (command === 'stop') {
    await fs.writeFile(path.join(folder, 'stop.request'), '');
    console.log(JSON.stringify({ status: 'OWNED_STOP_REQUESTED', token: session.token }));
  } else {
    const final = JSON.parse(await fs.readFile(path.join(folder, 'session-final.json'), 'utf8'));
    const absent = JSON.parse(await fs.readFile(path.join(folder, 'absent-proof.json'), 'utf8'));
    function alive(pid) {
      if (!Number.isInteger(pid) || pid < 1) return true;
      try {
        process.kill(pid, 0);
        return true;
      } catch (e) {
        return e.code !== 'ESRCH';
      }
    }
    async function listening(port) {
      return new Promise((resolve) => {
        const s = net.connect({ host: '127.0.0.1', port });
        s.setTimeout(2000);
        s.once('connect', () => {
          s.destroy();
          resolve(true);
        });
        s.once('error', (e) => {
          s.destroy();
          resolve(e.code !== 'ECONNREFUSED');
        });
        s.once('timeout', () => {
          s.destroy();
          resolve(true);
        });
      });
    }
    const live = [alive(final.child_pid), alive(final.controller_pid)],
      ports = [await listening(session.api_port), await listening(session.web_port)];
    const pass =
      final.status === 'CLEANED' &&
      final.token === session.token &&
      absent.database_absent === true &&
      absent.database === session.database &&
      absent.instance_id === session.attestation.instance_id &&
      absent.container_id === session.attestation.container_id &&
      !live.some(Boolean) &&
      !ports.some(Boolean);
    const proof = {
      status: pass ? 'PASS' : 'CLEANUP_BLOCKED',
      token: session.token,
      owned_pids_absent: live.map((x) => !x),
      owned_listeners_absent: ports.map((x) => !x),
      database_absent: absent.database_absent,
      unrelated_processes_signalled: false,
    };
    await fs.writeFile(path.join(folder, 'resources-proof.json'), JSON.stringify(proof, null, 2));
    console.log(JSON.stringify(proof));
    if (!pass) process.exitCode = 1;
  }
} else {
  const python = process.env.QA_PYTHON || path.resolve('apps/api/.venv/Scripts/python.exe');
  const env = {
    ...process.env,
    PYTHONPATH: [process.cwd(), path.resolve('apps/api')].join(path.delimiter),
  };
  if (!env.QA_DATABASE_ADMIN_URL || !env.QA_POSTGRES_INSTANCE_MANIFEST)
    throw Error('PROTECTED_QA_PROFILE_REQUIRED');
  async function runProbe(mode, folder) {
    return new Promise((resolve, reject) => {
      const p = spawn(python, ['-c', goalProfile ? goalProbe : probe, mode, folder], {
        env,
        windowsHide: true,
      });
      let output = '';
      p.stdout.on('data', (d) => {
        if (output.length < 32000) output += d;
      });
      p.stderr.on('data', () => {}); // Never persist exception SQL/credentials.
      p.on('error', () => reject(Error('PROBE_LAUNCH_FAILED')));
      p.on('close', (code) => {
        try {
          const result = JSON.parse(output);
          if (code !== 0) throw Error();
          resolve(result);
        } catch {
          reject(Error('SAFE_PROBE_FAILED'));
        }
      });
    });
  }
  if (['schema', 'readback', 'absent', ...(goalProfile ? ['baseline'] : [])].includes(command)) {
    const folder = goalProfile
      ? (await goalFolder(process.argv[3])).folder
      : path.resolve(process.argv[3]);
    const result = await runProbe(command, folder);
    await fs.writeFile(path.join(folder, `${command}-proof.json`), JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  } else if (command === 'start') {
    if (goalProfile) {
      cleanupWaitMs(env.QA_DATABASE_DROP_TIMEOUT_MS);
      await fs.access(path.resolve('tmp/qa-persisted-goal-guidance-build/browser/index.html'));
    }
    const attestation = await runProbe('attest', process.cwd());
    const token = crypto.randomBytes(8).toString('hex');
    const sessionRoot = goalProfile ? 'tmp/qa-persisted-goal-guidance' : 'tmp/qa-persisted-handoff';
    const folder = path.resolve(sessionRoot, token);
    await fs.mkdir(path.resolve(sessionRoot), { recursive: true });
    await fs.mkdir(folder); // Collision refuses reuse; never overwrite a prior run.
    async function freePort() {
      const s = net.createServer();
      await new Promise((r) => s.listen(0, '127.0.0.1', r));
      const p = s.address().port;
      await new Promise((r) => s.close(r));
      return p;
    }
    const apiPort = await freePort(),
      webPort = await freePort(),
      origin = `http://127.0.0.1:${webPort}`;
    const result = {
      token,
      folder,
      origin,
      api_port: apiPort,
      web_port: webPort,
      status: 'STARTING',
      synthetic: true,
      provider_mode: 'DISABLED',
      attestation,
      controller_pid: process.pid,
      external_connections: 'DENIED',
    };
    if (goalProfile)
      Object.assign(result, {
        purpose: goalPurpose,
        phase: 'GOAL_GUIDANCE',
        database: `vayujit_qa${token}_test`,
        approval_reference: env.QA_GOAL_GUIDANCE_APPROVAL_REFERENCE,
      });
    const file = path.join(folder, 'session.json');
    await fs.writeFile(file, JSON.stringify(result, null, 2));
    const child = spawn(
      python,
      [
        '-c',
        goalProfile ? goalBootstrap : bootstrap,
        '--port',
        String(apiPort),
        '--output',
        folder,
        '--token',
        token,
        '--migrate',
      ],
      {
        env: {
          ...env,
          QA_PHASE: goalProfile ? 'GOAL_GUIDANCE' : 'HANDOFF',
          QA_ORIGIN: origin,
          ...(goalProfile ? { QA_BROWSER_PHASE: '', QA_WORK_PACKAGE: 'GOAL_GUIDANCE' } : {}),
        },
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      },
    );
    result.child_pid = child.pid;
    let ended = false,
      bytes = 0,
      web;
    child.stdout.on('data', (d) => (bytes += d.length));
    child.stderr.on('data', (d) => (bytes += d.length));
    const exit = new Promise((r) => {
      child.once('error', () => {
        ended = true;
        r('LAUNCH_FAILED');
      });
      child.once('close', (c) => {
        ended = true;
        r(c);
      });
    });
    const delay = (ms) => new Promise((r) => setTimeout(r, ms));
    try {
      let ready = false;
      for (let i = 0; i < 300 && !ended; i++) {
        const w = await fetch(`http://127.0.0.1:${apiPort}/__qa/witness`)
          .then((r) => r.json())
          .catch(() => null);
        if (w?.disposable && w.token === token) {
          ready = true;
          break;
        }
        await delay(500);
      }
      if (!ready) throw Error('OWNED_RUNTIME_NOT_READY');
      result.schema_proof = await runProbe('schema', folder);
      web = await serve(webPort, apiPort, goalProfile ? 'GOAL_GUIDANCE' : 'HANDOFF', null, {
        root: goalProfile
          ? 'tmp/qa-persisted-goal-guidance-build/browser'
          : 'tmp/qa-persisted-handoff-build/browser',
        ...(goalProfile ? { goalToken: token } : {}),
      });
      result.status = 'READY';
      result.schema = 'ALEMBIC_HEAD';
      await fs.writeFile(file, JSON.stringify(result, null, 2));
      console.log(JSON.stringify(result));
      const expiry = Date.now() + 45 * 60 * 1000;
      while (
        !ended &&
        Date.now() < expiry &&
        !(await fs
          .access(path.join(folder, 'stop.request'))
          .then(() => true)
          .catch(() => false))
      )
        await delay(500);
    } catch (error) {
      result.safe_error =
        error.message === 'OWNED_RUNTIME_NOT_READY' ? error.message : 'HANDOFF_SESSION_FAILED';
    } finally {
      if (web) await new Promise((r) => web.close(r));
      child.stdin.end();
      let timer;
      result.child_exit = await Promise.race([
        exit,
        new Promise((r) => {
          timer = setTimeout(() => r('TIMEOUT'), cleanupWaitMs(env.QA_DATABASE_DROP_TIMEOUT_MS));
        }),
      ]);
      globalThis.clearTimeout(timer);
      if (result.child_exit === 'TIMEOUT') child.kill();
      result.cleanup = await fs
        .readFile(path.join(folder, 'cleanup.json'), 'utf8')
        .then(JSON.parse)
        .catch(() => null);
      result.status =
        result.child_exit === 0 && result.cleanup?.database_absent ? 'CLEANED' : 'CLEANUP_BLOCKED';
      result.raw_output_persisted = false;
      result.discarded_output_bytes = bytes;
      await fs.writeFile(path.join(folder, 'session-final.json'), JSON.stringify(result, null, 2));
      console.log(JSON.stringify(result));
    }
  } else throw Error('EXPLICIT_HANDOFF_COMMAND_REQUIRED');
}
