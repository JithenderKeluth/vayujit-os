import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { serve } from './server.mjs';
import { bootstrap, probe } from './persisted-handoff-profile.mjs';
import { cleanupWaitMs } from './safety.mjs';

const python = process.env.QA_PYTHON || path.resolve('apps/api/.venv/Scripts/python.exe');
const env = {
  ...process.env,
  PYTHONPATH: [process.cwd(), path.resolve('apps/api')].join(path.delimiter),
};
if (!env.QA_DATABASE_ADMIN_URL || !env.QA_POSTGRES_INSTANCE_MANIFEST)
  throw Error('PROTECTED_QA_PROFILE_REQUIRED');
export async function runProbe(mode, folder) {
  return new Promise((resolve, reject) => {
    const p = spawn(python, ['-c', probe, mode, folder], { env, windowsHide: true });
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
const command = process.argv[2];
if (['schema', 'readback', 'absent'].includes(command)) {
  const folder = path.resolve(process.argv[3]);
  const result = await runProbe(command, folder);
  await fs.writeFile(path.join(folder, `${command}-proof.json`), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} else if (command === 'start') {
  const attestation = await runProbe('attest', process.cwd());
  const token = crypto.randomBytes(8).toString('hex');
  const folder = path.resolve('tmp/qa-persisted-handoff', token);
  await fs.mkdir(folder, { recursive: true });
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
  const file = path.join(folder, 'session.json');
  await fs.writeFile(file, JSON.stringify(result, null, 2));
  const child = spawn(
    python,
    ['-c', bootstrap, '--port', String(apiPort), '--output', folder, '--token', token, '--migrate'],
    {
      env: { ...env, QA_PHASE: 'HANDOFF', QA_ORIGIN: origin },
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
    web = await serve(webPort, apiPort, 'HANDOFF', null, {
      root: 'tmp/qa-persisted-handoff-build/browser',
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
