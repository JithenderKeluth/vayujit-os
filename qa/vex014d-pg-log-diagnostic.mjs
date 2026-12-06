// Read-only fixed QA-container diagnostics. No raw server text, SQL or data is retained.
import { spawnSync } from 'node:child_process';
const r = spawnSync(
  'docker',
  ['logs', '--tail', '180', 'a06480a4e71135da13f225685c8809b0d30255cf53209d93bb0123097b1fec23'],
  { encoding: 'utf8', windowsHide: true },
);
const findings = [];
for (const line of (r.stdout + '\n' + r.stderr).split(/\r?\n/)) {
  if (!/ERROR:|FATAL:/.test(line)) continue;
  findings.push({
    classification:
      [
        'deadlock',
        'duplicate key',
        'violates',
        'could not',
        'serialization',
        'permission denied',
        'connection',
        'timeout',
      ].find((x) => line.includes(x)) || 'UNCLASSIFIED_DATABASE_ERROR',
    constraint: line.match(/constraint "([a-z0-9_]+)"/)?.[1] || null,
  });
}
console.log(JSON.stringify({ exit_code: r.status, findings, raw_output_persisted: false }));
