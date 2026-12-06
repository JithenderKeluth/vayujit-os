// Before-only source execution with fake query/session; no application import, config or database.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
if (process.argv[2] !== 'before') throw Error('EXPLICIT_BEFORE_REPRO_REQUIRED');
const python = path.resolve('apps/api/.venv/Scripts/python.exe');
const code = String.raw`
import ast, hashlib, json
from pathlib import Path
from types import SimpleNamespace
source=Path('apps/api/vayujit_api/intelligence/sourcing_service.py').read_text(encoding='utf-8')
node=next(n for n in ast.parse(source).body if isinstance(n,ast.FunctionDef) and n.name=='compare_quotes')
class Column:
 def __eq__(self,other): return self
class Model:
 owner_id=rfq_id=supplier_id=version=Column()
class Query:
 def where(self,*args): return self
 def order_by(self,*args): return self
class FakeSession:
 def __init__(self,rows): self.rows=rows
 def scalars(self,query): return self.rows
ns={'select':lambda model:Query(),'SupplierQuote':Model,'dump':vars}
exec(compile(ast.Module(body=[node],type_ignores=[]),'<source-only-comparison>','exec'),ns)
rows=[SimpleNamespace(currency='INR',unit_price='10.0000',moq=100,valid_until='2000-01-01T00:00:00Z',payload={'pack_size':1}),SimpleNamespace(currency='INR',unit_price='9.0000',moq=500,valid_until=None,payload={'pack_size':12})]
checks=[]
for label,values in [('empty',[]),('single_expired',rows[:1]),('same_currency_incompatible_missing_basis',rows)]:
 result=ns['compare_quotes'](FakeSession(values),SimpleNamespace(id='synthetic-owner'),'synthetic-rfq')
 assert result['comparable'] is True, 'Original defect no longer reproduced; do not manufacture before evidence'
 checks.append({'case':label,'status':'DEFECT_REPRODUCED','actual_comparable':result['comparable'],'actual_status':result['status']})
print(json.dumps({'scope':'SOURCE_FUNCTION_WITH_FAKE_QUERY_SESSION_NO_APP_IMPORT_OR_DATABASE','source_sha256':hashlib.sha256(source.encode()).hexdigest(),'checks':checks,'passed':len(checks)}))
`;
const report = JSON.parse(
  execFileSync(python, ['-I', '-c', code], { encoding: 'utf8', maxBuffer: 100000 }),
);
const out = path.resolve(`tmp/qa-vex014-evidence/source-before-${Date.now()}`);
await fs.mkdir(out, { recursive: true });
await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ out, passed: report.passed, scope: report.scope }));
