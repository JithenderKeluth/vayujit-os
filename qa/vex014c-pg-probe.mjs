// Read-only existing signed-lifecycle probe. Never creates, drops, migrates or recovers a DB.
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildPersistedProbe } from './persisted-handoff-profile.mjs';
const [mode, argument] = process.argv.slice(2);
if (!['schema', 'readback', 'absent'].includes(mode))
  throw Error('EXACT_VEX014C_PROBE_MODE_REQUIRED');
const folder = path.resolve(argument || ''),
  root = path.resolve('tmp/qa-vex014c-postgres'),
  token = path.basename(folder);
if (!/^[a-f0-9]{16}$/.test(token) || folder !== path.join(root, token))
  throw Error('EXACT_VEX014C_FOLDER_REQUIRED');
for (const p of [root, folder, path.join(folder, 'session.json')])
  if ((await fs.lstat(p)).isSymbolicLink()) throw Error('PROBE_LINK_DENIED');
const code = buildPersistedProbe(
  String.raw`
                ids=json.loads((folder/'fixture-ids.json').read_text())
                saved=c.execute(text('select owner_id,product_id,version,payload,evaluation_fingerprint from intelligence_sourcing_quote_comparisons where id=:id'),{'id':ids['snapshot']}).mappings().one()
                assert str(saved['owner_id'])==ids['owner'] and str(saved['product_id'])==ids['product']
                body=saved['payload']; projection=body['projection']; result=projection['recorded_price_comparison']
                assert result['requested_quantity']=='100' and result['requested_unit']=='PIECE'
                assert result['ranking_eligible'] and [r['rank'] for r in result['ranking']]==[1,1]
                assert result['rows'][0]['normalized']['unit_price']=='10.1001'
                assert result['rows'][0]['normalized']['currency']=='INR'
                assert projection['rows'][0]['original']['unit_price']=='12345678901234.5678'
                assert projection['rows'][0]['original']['evidence_refs']==['synthetic:offline-quote']
                count=c.scalar(text('select count(*) from audit_events where entity_id=:id and action=:action'),{'id':ids['snapshot'],'action':'intelligence.sourcing_comparison_created'})
                assert count==1
                browser_file=folder/'browser-expected-snapshots.json'
                verified=[]
                if browser_file.exists():
                    for expected in json.loads(browser_file.read_text()):
                        row=c.execute(text('select owner_id,product_id,payload from intelligence_sourcing_quote_comparisons where id=:id'),{'id':expected['id']}).mappings().one()
                        assert str(row['owner_id'])==ids['owner'] and str(row['product_id'])==ids['product']
                        assert row['payload']==expected['payload']
                        verified.append(expected['id'])
                rfq=c.execute(text('select approved_at,dispatch_status from intelligence_rfqs where id=:id'),{'id':ids['rfq']}).mappings().one()
                assert rfq['approved_at'] is None and rfq['dispatch_status']=='not_sent'
                assert c.scalar(text('select count(*) from users'))==1
                assert c.scalar(text('select count(*) from marketplace_accounts'))==0
                product=c.execute(text('select price_amount,cost_amount from products where id=:id'),{'id':ids['product']}).mappings().one()
                assert product['price_amount'] is None and product['cost_amount'] is None
                base.update(browser_snapshot_bodies_verified=verified,human_approval_unchanged=True,marketplace_accounts=0,product_prices='UNKNOWN',single_owner=True)
                base.update(snapshot=ids['snapshot'],product=ids['product'],readback='PASS',currency='INR',original_precision='EXACT',fresh_process=True)
`,
  String.raw`
    assert session['purpose']=='VEX014C' and session['token']==folder.name
    import re
    assert re.fullmatch(r'owner-message:[A-Za-z0-9_-]{4,80}',session['approval_reference'])
    assert not re.search(r'REPLACE|PENDING|MISSING',session['approval_reference'],re.I)
`,
  String.raw`
    assert guard.manifest['instance_id']=='389b97d2-a4cd-4d9b-972e-6bb2bf5785eb'
`,
);
const result = spawnSync(
  process.env.QA_PYTHON || path.resolve('apps/api/.venv/Scripts/python.exe'),
  ['-c', code, mode, folder],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PYTHONPATH: [process.cwd(), path.resolve('apps/api')].join(path.delimiter),
    },
    windowsHide: true,
    encoding: 'utf8',
  },
);
let safe;
try {
  safe = JSON.parse(result.stdout);
} catch {
  safe = { status: 'FAIL', safe_code: 'VEX014C_READONLY_PROBE_FAILED' };
}
await fs.writeFile(path.join(folder, `${mode}-proof.json`), JSON.stringify(safe, null, 2));
console.log(JSON.stringify(safe));
if (result.status !== 0) process.exitCode = 1;
