// One existing task-owned database, existing guard, read-only transaction. No raw SQL errors.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { buildPersistedProbe } from './persisted-handoff-profile.mjs';
import { exactFolder, INSTANCE } from './vex014d-pg-profile.mjs';
const { folder } = exactFolder(process.argv[2]);
const code = buildPersistedProbe(
  String.raw`
                ids=json.loads((folder/'fixture-ids.json').read_text())
                rows=c.execute(text('select id,payload from intelligence_sourcing_quote_comparisons where owner_id=:owner order by created_at desc limit 3'),{'owner':ids['owner']}).mappings().all()
                safe=[]
                for row in rows:
                    p=row['payload']['projection']['recorded_price_comparison']
                    safe.append({'id':str(row['id']),'recorded_price_comparison':p})
                audits=c.execute(text('select action,entity_id,metadata_json from audit_events where actor_id=:owner and action=:action'),{'owner':ids['owner'],'action':'intelligence.economic_context_updated'}).mappings().all()
                base.update(status='PASS',comparisons=safe,context_update_audits=[{'entity_id':str(x['entity_id']),'metadata':x['metadata_json']} for x in audits])
`,
  String.raw`
    assert session['purpose']=='VEX014D_PG' and session['token']==folder.name
`,
  `    assert guard.manifest['instance_id']=='${INSTANCE}'`,
);
const r = spawnSync(process.env.QA_PYTHON, ['-c', code, 'readback', folder], {
  env: {
    ...process.env,
    PYTHONPATH: [process.cwd(), path.resolve('apps/api')].join(path.delimiter),
  },
  encoding: 'utf8',
  windowsHide: true,
  timeout: 60000,
});
let result;
try {
  result = JSON.parse(r.stdout);
} catch {
  result = { status: 'FAIL', raw_output_persisted: false };
}
await fs.writeFile(path.join(folder, 'diagnostic-proof.json'), JSON.stringify(result, null, 2), {
  flag: 'wx',
});
console.log(JSON.stringify(result));
if (r.status !== 0) process.exitCode = 1;
