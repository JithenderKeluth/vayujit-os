// QA-only wrappers: reuse the signed lifecycle and real app, never override auth.
// Embedded Python avoids triggering the normal development API's Python autoreloader.
export function validHandoffSession(session) {
  return (
    session?.status === 'READY' &&
    session.schema === 'ALEMBIC_HEAD' &&
    session.synthetic === true &&
    session.provider_mode === 'DISABLED' &&
    /^[a-f0-9]{16}$/.test(session.token) &&
    Number.isInteger(session.web_port) &&
    session.web_port > 0 &&
    session.web_port <= 65535 &&
    session.origin === `http://127.0.0.1:${session.web_port}`
  );
}
export function buildPersistedBootstrap(phase = 'HANDOFF') {
  if (!['HANDOFF', 'GOAL_GUIDANCE'].includes(phase)) throw Error('PERSISTED_PROFILE_DENIED');
  return String.raw`
import os, sys, json, traceback
from pathlib import Path
from sqlalchemy.engine import make_url
from qa.postgres_instance import approved_guard
out = Path(sys.argv[sys.argv.index('--output') + 1])
try:
    assert os.environ.get('QA_PHASE') == '${phase}'
    assert '--migrate' in sys.argv
    guard = approved_guard(make_url(os.environ['QA_DATABASE_ADMIN_URL']))
    assert guard is not None
${phase === 'GOAL_GUIDANCE' ? "    assert guard.manifest['instance_id'] == '389b97d2-a4cd-4d9b-972e-6bb2bf5785eb'" : ''}
    import qa.network_guard as network
    original = network.restrict_egress
    def restricted(port, **kwargs):
        assert port == 55432
        assert os.environ['VAYUJIT_INTELLIGENCE_EXTERNAL_PROVIDER_MODE'] == 'DISABLED'
        assert os.environ['VAYUJIT_INTELLIGENCE_EXTERNAL_KILL_SWITCH'] == 'true'
        restore = original(port, local_supplier_fixture=${phase === 'HANDOFF' ? 'True' : 'False'})
        # Prove documentation-only DNS does not authorize a real connection.
        import socket
        s = socket.socket()
        try:
            try:
                s.connect(('93.184.216.34',443))
            except OSError:
                pass
            else:
                raise AssertionError('EGRESS_GUARD_FAILED')
        finally:
            s.close()
        return restore
    network.restrict_egress = restricted
    from qa.fixture_server import run
    run()
except Exception as error:
    out.mkdir(parents=True, exist_ok=True)
    (out/'fixture-failure.json').write_text(json.dumps({
        'code':'HANDOFF_FIXTURE_FAILED','exception_type':type(error).__name__,
        'frames':[{'file':Path(f.filename).name,'line':f.lineno,'function':f.name}
                  for f in traceback.extract_tb(error.__traceback__)]}))
    sys.exit(1)
`;
}
export const bootstrap = buildPersistedBootstrap();

export function buildPersistedProbe(readback, sessionCheck = '', instanceCheck = '') {
  return String.raw`
import os, sys, json
from pathlib import Path
from sqlalchemy import text
from sqlalchemy.engine import make_url
from alembic.config import Config
from alembic.script import ScriptDirectory
from qa.postgres_instance import approved_guard
try:
    mode, folder = sys.argv[1], Path(sys.argv[2])
    assert mode in {'attest','schema','baseline','readback','absent'}
    guard = approved_guard(make_url(os.environ['QA_DATABASE_ADMIN_URL']))
    assert guard is not None
${instanceCheck}
    base = {'container_id':guard.manifest['container_id'],
            'instance_id':guard.manifest['instance_id'], 'endpoint':'127.0.0.1:55432',
            'role':'vayujit_qa_admin'}
    if mode == 'attest':
        print(json.dumps(base)); sys.exit(0)
    session = json.loads((folder/'session.json').read_text())
${sessionCheck}
    token = session['token']
    record = guard.load(token)
    name = 'vayujit_qa'+token+'_test'
    admin = guard.engine()
    with admin.connect() as c:
        row = c.execute(text('select oid,pg_get_userbyid(datdba) as owner from pg_database where datname=:n'),{'n':name}).mappings().first()
        active = c.scalar(text('select count(*) from pg_stat_activity where datname=:n'),{'n':name})
    admin.dispose()
    if mode == 'absent':
        assert row is None and active == 0 and record['state'] == 'DROPPED'
        base.update(database=name,database_absent=True,active_sessions=0,lifecycle='DROPPED')
    else:
        assert record['state'] == 'ACTIVE' and row is not None
        assert row['owner'] == 'vayujit_qa_admin' and row['oid'] == record['oid']
        engine = guard.engine(name)
        with engine.connect() as c:
            c.execute(text('SET TRANSACTION READ ONLY'))
            marker = c.execute(text('select * from test_database_marker where marker_id=1')).mappings().one()
            assert marker['suite_token'] == token and marker['creation_id'] == record['creation_id']
            cfg = Config('apps/api/alembic.ini')
            cfg.set_main_option('script_location',str(Path('apps/api/alembic').resolve()))
            expected = sorted(ScriptDirectory.from_config(cfg).get_heads())
            actual = sorted(c.scalars(text('select version_num from alembic_version')))
            assert actual == expected
            base.update(database=name,schema='ALEMBIC_HEAD',migration_heads=actual,marker_verified=True,read_only=True)
            if mode in {'baseline','readback'}:
${readback}
        engine.dispose()
    print(json.dumps(base))
except Exception as error:
    print(json.dumps({'status':'FAIL','safe_code':'HANDOFF_PROBE_FAILED','exception_type':type(error).__name__}))
    sys.exit(1)
`;
}

export const probe = buildPersistedProbe(String.raw`
                ids = json.loads((folder/'fixture-ids.json').read_text())
                draft = dict(c.execute(text('select id,owner_id,product_id,channel,intended_currency,intended_price_amount,version,readiness_state,human_review_state from catalog_listing_drafts where id=:id'),{'id':ids['draft']}).mappings().one())
                assert str(draft['product_id']) == ids['product'] and draft['channel'] == 'amazon_in'
                assert draft['intended_currency'] == 'INR' and draft['intended_price_amount'] is None
                assert draft['version'] == ids['draft_version'] and draft['human_review_state'] == 'not_reviewed'
                op = c.execute(text('select id,owner_id,product_id from intelligence_product_opportunities where id=:id'),{'id':ids['opportunity']}).mappings().one()
                assert str(op['product_id']) == ids['product'] and op['owner_id'] == draft['owner_id']
                context = c.execute(text('select product_id,product_opportunity_id,canonical_supplier_id,base_currency from intelligence_economic_contexts where id=:id'),{'id':ids['context']}).mappings().one()
                assert str(context['product_id']) == ids['product']
                assert str(context['product_opportunity_id']) == ids['opportunity']
                assert str(context['canonical_supplier_id']) == ids['supplier']
                assert c.scalar(text('select count(*) from users')) == 1
                assert c.scalar(text("select count(*) from pg_constraint where conname='ck_users_single_owner'")) == 1
                counts = {}
                for table in ['products','intelligence_product_opportunities','intelligence_suppliers',
                              'intelligence_cross_marketplace_suppliers','intelligence_economic_contexts',
                              'catalog_listing_drafts']:
                    counts[table] = c.scalar(text('select count(*) from '+table))
                    assert counts[table] == 1
                assert c.scalar(text('select count(*) from marketplace_accounts')) == 0
                product = c.execute(text('select owner_id,price_amount,cost_amount from products where id=:id'),{'id':ids['product']}).mappings().one()
                assert product['owner_id'] == draft['owner_id']
                assert product['price_amount'] is None and product['cost_amount'] is None
                for table in ['intelligence_economic_quote_inputs','intelligence_economic_cost_components']:
                    assert c.scalar(text('select count(*) from '+table)) == 0
                base.update(draft={k:str(v) if v is not None else None for k,v in draft.items()},
                            context={k:str(v) for k,v in context.items()},single_owner=True,exact_graph=True,
                            fixture_counts=counts,marketplace_accounts=0,product_price=None,product_cost=None,
                            quote_inputs=0,cost_components=0)
`);
