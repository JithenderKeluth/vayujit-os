// Actual pure calculator functions, synthetic snapshot arguments; no app or database imports.
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { scaledTotal, OS_KEYS } from './vex014d-pg-profile.mjs';
const code = String.raw`
import ast,json,uuid
from pathlib import Path
from types import SimpleNamespace
from collections.abc import Mapping
from decimal import Decimal,ROUND_HALF_UP,InvalidOperation
file=Path('apps/api/vayujit_api/intelligence/economic_calculation_service.py')
tree=ast.parse(file.read_text())
names={'_decimal','_money','_upper','_json','_lineage','_line','_evaluate_source','_apply_fx','_freight_line','_calculate'}
body=[ast.ImportFrom(module='__future__',names=[ast.alias(name='annotations')],level=0)]
body += [n for n in tree.body if isinstance(n,ast.FunctionDef) and n.name in names]
body += [n for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(t,ast.Name) and t.id in {'SUPPORTED_BASES','STORAGE_QUANTUM'} for t in n.targets)]
ns={'Decimal':Decimal,'ROUND_HALF_UP':ROUND_HALF_UP,'InvalidOperation':InvalidOperation,'Mapping':Mapping,'uuid':uuid}
exec(compile(ast.fix_missing_locations(ast.Module(body=body,type_ignores=[])),str(file),'exec'),ns)
rows=[]
for case,price,provenance,freshness in [('override','9.25000001','ASSUMED','CURRENT'),('desktop-refresh','14.0001','QUOTED','CURRENT'),('mobile-refresh','15.0001','QUOTED','CURRENT'),('stale','9.25000001','ASSUMED','STALE'),('unknown',None,'UNKNOWN','UNKNOWN')]:
    payload={'context':{'target_quantity':'100','quantity_unit':'PIECE','base_currency':'INR'},'quotes':[{'id':'synthetic-unit-input','unit_price':price,'currency':'INR','unit_basis':'PER_UNIT','provenance':provenance,'freshness':freshness,'moq':'50','metadata_json':{}}],'components':[],'assumptions':[]}
    r=ns['_calculate'](SimpleNamespace(payload=payload,completeness='PARTIAL'),SimpleNamespace(),[])
    assert 'FREIGHT' in r['missing_inputs']
    if price is None: assert r['per_unit_cost'] is None and r['status']=='INSUFFICIENT'
    if freshness=='STALE': assert 'Calculation includes stale inputs.' in r['warnings']
    rows.append({'id':case,'snapshot_argument':payload,'calculation_version':'landed-cost-v1','policy_version':'known-cost-v1','per_unit_cost':str(r['per_unit_cost']) if r['per_unit_cost'] is not None else None,'total_included_cost':str(r['total_included_cost']),'status':r['status'],'missing_inputs':r['missing_inputs'],'warnings':r['warnings']})
print(json.dumps(rows))
`;
const r = spawnSync(path.resolve('apps/api/.venv/Scripts/python.exe'), ['-I', '-c', code], {
  env: Object.fromEntries(OS_KEYS.filter((k) => process.env[k]).map((k) => [k, process.env[k]])),
  encoding: 'utf8',
  windowsHide: true,
});
let rows = [];
if (r.status === 0) {
  rows = JSON.parse(r.stdout);
  for (const row of rows) {
    const p = row.snapshot_argument.quotes[0].unit_price;
    if (p !== null && row.total_included_cost !== scaledTotal(p, 100))
      throw Error('ACTUAL_CALCULATOR_ORACLE_MISMATCH');
  }
}
const folder = path.resolve('tmp/qa-vex014d-pg-evidence');
await fs.mkdir(folder, { recursive: true });
const file = path.join(folder, `decimal-check-${Date.now()}.json`);
const proof = {
  status: r.status === 0 && rows.length === 5 ? 'PASS' : 'FAIL',
  scope: 'ACTUAL_PURE_FUNCTIONS_SYNTHETIC_SNAPSHOT_ARGUMENTS; NO_AUTH_SQL_OR_POSTGRESQL',
  independent_oracle: 'Integer-scaled BigInt,8 decimal places; no binary floating point',
  cases: rows,
  raw_output_persisted: false,
};
await fs.writeFile(file, JSON.stringify(proof, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ file, status: proof.status, cases: rows.length }));
if (proof.status !== 'PASS') process.exitCode = 1;
