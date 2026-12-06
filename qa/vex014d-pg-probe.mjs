// Fresh-process read-only agreement; reuse signed lifecycle/marker/OID/head checks.
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { buildPersistedProbe } from './persisted-handoff-profile.mjs';
import { exactFolder, INSTANCE } from './vex014d-pg-profile.mjs';
const [mode, value] = process.argv.slice(2);
if (!['schema', 'readback', 'absent', 'final-absent'].includes(mode))
  throw Error('EXACT_D_READONLY_MODE_REQUIRED');
const { folder } = exactFolder(value);
for (const f of [path.dirname(folder), folder, path.join(folder, 'session.json')])
  if ((await fs.lstat(f)).isSymbolicLink()) throw Error('D_PROBE_LINK_DENIED');
const code = buildPersistedProbe(
  String.raw`
                from decimal import Decimal
                ids=json.loads((folder/'fixture-ids.json').read_text())
                expected=json.loads((folder/'browser-expected-linkage.json').read_text())
                verified={'inputs':[],'snapshots':[],'calculations':[],'comparisons':[]}
                assert c.scalar(text('select count(*) from users'))==1
                opportunity=c.execute(text('select owner_id,product_id from intelligence_product_opportunities where id=:id'),{'id':ids['opportunity']}).mappings().one()
                assert str(opportunity['owner_id'])==ids['owner'] and str(opportunity['product_id'])==ids['product']
                links=list(c.scalars(text('select supplier_id from intelligence_cross_marketplace_supplier_links where owner_id=:owner and canonical_supplier_id=:id'),{'owner':ids['owner'],'id':ids['canonical_supplier']}))
                assert ids['supplier'] in {str(x) for x in links}
                for item in expected['inputs']:
                    row=c.execute(text('select owner_id,context_id,product_id,supplier_id,supplier_quote_id,unit_price,currency,metadata_json from intelligence_economic_quote_inputs where id=:id'),{'id':item['id']}).mappings().one()
                    assert str(row['owner_id'])==ids['owner'] and str(row['product_id'])==ids['product']
                    assert row['metadata_json']==item['metadata_json']
                    link=row['metadata_json']['recorded_quote_link_v1']
                    assert str(row['supplier_quote_id'])==link['quote_id'] and str(row['supplier_id'])==link['supplier_id']
                    amount=(link.get('override') or {}).get('value',link['normalized']['unit_price'])
                    assert row['unit_price']==Decimal(amount) and row['currency']=='INR'
                    ctx=c.execute(text('select owner_id,product_id,product_opportunity_id,canonical_supplier_id,target_quantity,quantity_unit,base_currency from intelligence_economic_contexts where id=:id'),{'id':row['context_id']}).mappings().one()
                    assert str(ctx['owner_id'])==ids['owner'] and str(ctx['product_id'])==ids['product']
                    assert ctx['target_quantity']==Decimal('100') and ctx['quantity_unit']=='PIECE' and ctx['base_currency']=='INR'
                    if ctx['product_opportunity_id'] is not None: assert str(ctx['product_opportunity_id'])==ids['opportunity'] and str(ctx['canonical_supplier_id'])==ids['canonical_supplier']
                    source=c.execute(text('select owner_id,quote_id,version,snapshot from intelligence_supplier_quote_versions where id=:id'),{'id':link['quote_version_snapshot_id']}).mappings().one()
                    assert str(source['owner_id'])==ids['owner'] and str(source['quote_id'])==link['quote_id'] and source['version']==link['quote_version']
                    assert source['snapshot']==link['source_version']['snapshot']
                    saved=c.execute(text('select owner_id,product_id,payload from intelligence_sourcing_quote_comparisons where id=:id'),{'id':link['comparison_id']}).mappings().one()
                    assert str(saved['owner_id'])==ids['owner'] and str(saved['product_id'])==ids['product']
                    assert saved['payload']['snapshot_integrity']==link['comparison_integrity']
                    frozen=next(r for r in saved['payload']['projection']['recorded_price_comparison']['rows'] if r['quote_id']==link['quote_id'] and r['version']==link['quote_version'])
                    assert frozen['normalized']==link['normalized']
                    assert next(r for r in saved['payload']['projection']['rows'] if r['quote_id']==link['quote_id'])['original']==link['original']
                    assert link['original']['evidence_refs']==['synthetic:offline-quote']
                    if link['quote_version']==1: assert link['original']['unit_price']=='12345678901234.5678'
                    assert c.scalar(text('select count(*) from audit_events where entity_id=:id and action=:action'),{'id':item['id'],'action':'intelligence.economic_quote_recorded'})==1
                    verified['inputs'].append({'id':item['id'],'price':str(row['unit_price']),'currency':row['currency'],'quote_version':link['quote_version'],'comparison_id':link['comparison_id']})
                for item in expected['snapshots']:
                    row=c.execute(text('select owner_id,context_id,payload,version from intelligence_economic_input_snapshots where id=:id'),{'id':item['id']}).mappings().one()
                    assert str(row['owner_id'])==ids['owner'] and row['payload']==item['payload'] and row['version']==item['version']
                    verified['snapshots'].append(item['id'])
                for item in expected['calculations']:
                    calc=item['calculation']; row=c.execute(text('select owner_id,snapshot_id,total_included_cost,per_unit_cost,target_quantity,status,missing_inputs,warnings,calculation_version,policy_version from intelligence_economic_calculations where id=:id'),{'id':calc['id']}).mappings().one()
                    assert str(row['owner_id'])==ids['owner'] and str(row['snapshot_id'])==calc['snapshot_id']
                    for field in ['total_included_cost','per_unit_cost','target_quantity']:
                        assert row[field]==Decimal(item['exact_amounts'][field])
                    assert row['status']=='PARTIAL' and 'FREIGHT' in row['missing_inputs']
                    assert row['calculation_version']=='landed-cost-v1' and row['policy_version']=='known-cost-v1'
                    frozen_payload=c.scalar(text('select payload from intelligence_economic_input_snapshots where id=:id'),{'id':row['snapshot_id']})
                    input_link=frozen_payload['quotes'][0]['metadata_json']['recorded_quote_link_v1']
                    for line in item['breakdown']:
                        found=c.execute(text('select lineage from intelligence_economic_calculation_breakdowns where id=:id'),{'id':line['id']}).mappings().one()
                        assert found['lineage']==line['lineage']
                        if line['category']=='PRODUCT_COST' and line['inclusion_status']=='INCLUDED':
                            assert found['lineage']['recorded_quote']=={k:input_link.get(k) for k in ['comparison_id','quote_id','quote_version','quote_version_snapshot_id','override']}
                    verified['calculations'].append({'id':calc['id'],**item['exact_amounts']})
                for item in expected['comparisons']:
                    row=c.execute(text('select owner_id,product_id,payload from intelligence_sourcing_quote_comparisons where id=:id'),{'id':item['id']}).mappings().one()
                    assert str(row['owner_id'])==ids['owner'] and str(row['product_id'])==ids['product'] and row['payload']==item['payload']
                    verified['comparisons'].append(item['id'])
                rfq=c.execute(text('select approved_at,dispatch_status from intelligence_rfqs where id=:id'),{'id':ids['rfq']}).mappings().one()
                assert rfq['approved_at'] is None and rfq['dispatch_status']=='not_sent'
                assert c.scalar(text('select count(*) from intelligence_sourcing_decisions'))==0
                assert c.scalar(text('select count(*) from marketplace_accounts'))==0
                product=c.execute(text('select price_amount,cost_amount from products where id=:id'),{'id':ids['product']}).mappings().one()
                assert product['price_amount'] is None and product['cost_amount'] is None
                failed=json.loads((folder/'attempt-1'/'browser-expected-linkage.json').read_text())
                preserved=[]
                for item in failed['inputs']:
                    row=c.execute(text('select context_id,metadata_json,unit_price from intelligence_economic_quote_inputs where id=:id'),{'id':item['id']}).mappings().one()
                    assert row['metadata_json']==item['metadata_json']
                    link=row['metadata_json']['recorded_quote_link_v1']
                    if link['quote_version']==1: assert link['original']['unit_price']=='12345678901234.5678'
                    ctx=c.execute(text('select base_currency,version from intelligence_economic_contexts where id=:id'),{'id':row['context_id']}).mappings().one()
                    preserved.append({'input_id':item['id'],'quote_version':link['quote_version'],'context_currency':ctx['base_currency'],'context_version':ctx['version'],'price':str(row['unit_price'])})
                base.update(status='PASS',agreement=verified,failed_attempt_inputs_preserved=preserved,fresh_process=True,human_approval_unchanged=True,product_prices='UNKNOWN',provider_accounts=0,races=expected['races'])
`,
  String.raw`
    assert session['purpose']=='VEX014D_PG' and session['token']==folder.name
    import re
    assert re.fullmatch(r'owner-message:vex014d-[A-Za-z0-9_-]{4,60}',session['approval_reference'])
`,
  String.raw`
    assert guard.manifest['instance_id']=='${INSTANCE}'
`,
).replace(
  "except Exception as error:\n    print(json.dumps({'status':'FAIL','safe_code':'HANDOFF_PROBE_FAILED','exception_type':type(error).__name__}))",
  "except Exception as error:\n    import traceback\n    print(json.dumps({'status':'FAIL','safe_code':'HANDOFF_PROBE_FAILED','exception_type':type(error).__name__,'frames':[{'file':Path(f.filename).name,'line':f.lineno,'function':f.name} for f in traceback.extract_tb(error.__traceback__)]}))",
);
const r = spawnSync(
  process.env.QA_PYTHON || path.resolve('apps/api/.venv/Scripts/python.exe'),
  ['-c', code, mode === 'final-absent' ? 'absent' : mode, folder],
  {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PYTHONPATH: [process.cwd(), path.resolve('apps/api')].join(path.delimiter),
    },
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60000,
  },
);
let proof;
try {
  proof = JSON.parse(r.stdout);
} catch {
  proof = {
    status: 'FAIL',
    safe_code: 'D_READONLY_PROOF_UNAVAILABLE',
    raw_output_persisted: false,
  };
}
await fs.writeFile(path.join(folder, `${mode}-proof.json`), JSON.stringify(proof, null, 2), {
  flag: 'wx',
});
console.log(JSON.stringify(proof));
if (r.status !== 0) process.exitCode = 1;
