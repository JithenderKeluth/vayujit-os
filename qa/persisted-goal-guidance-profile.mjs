// Pure QA configuration. Importing this module never connects to PostgreSQL.
import {
  buildPersistedBootstrap,
  buildPersistedProbe,
  validHandoffSession,
} from './persisted-handoff-profile.mjs';
import { isDeepStrictEqual } from 'node:util';
export const goalInstance = '389b97d2-a4cd-4d9b-972e-6bb2bf5785eb';
export const goalPurpose = 'SELECTED_GOAL_GUIDANCE';
export function validGoalApprovalReference(value) {
  // Operator acknowledgement/correlation only, NOT a substitute for an actual owner grant.
  return (
    typeof value === 'string' &&
    /^owner-message:[a-zA-Z0-9_-]{4,80}$/.test(value) &&
    !/REPLACE|PENDING|MISSING/i.test(value)
  );
}
export function validGoalSession(s) {
  return (
    validHandoffSession(s) &&
    s.purpose === goalPurpose &&
    s.phase === 'GOAL_GUIDANCE' &&
    Number.isInteger(s.api_port) &&
    s.api_port > 0 &&
    s.api_port <= 65535 &&
    s.api_port !== s.web_port &&
    Number.isInteger(s.controller_pid) &&
    s.controller_pid > 0 &&
    s.database === `vayujit_qa${s.token}_test` &&
    validGoalApprovalReference(s.approval_reference) &&
    s.attestation?.instance_id === goalInstance &&
    s.attestation?.endpoint === '127.0.0.1:55432' &&
    s.attestation?.role === 'vayujit_qa_admin' &&
    /^[a-f0-9]{64}$/.test(s.attestation?.container_id || '')
  );
}
export function syntheticGoalSpecs(token) {
  if (!/^[a-f0-9]{16}$/.test(token)) throw Error('GOAL_FIXTURE_TOKEN_DENIED');
  return [
    ['A', 'AMAZON_IN', 'home organization', 300000],
    ['B', 'FLIPKART_IN', 'outdoor storage', 100000],
  ].map(([label, marketplace, category, capital]) => ({
    raw_goal: `[QA SYNTHETIC] Goal ${label} ${token}: review ${category}; supplier price is unknown; no external research.`,
    structured_goal: {
      marketplace,
      category,
      capital,
      currency: 'INR',
      supplier_price: null,
      constraints: ['Synthetic QA only', 'No external research'],
      commerce_context: {
        marketplace,
        budget_amount: capital,
        currency: 'INR',
        constraints: [`Synthetic goal ${label}`, 'Supplier price UNKNOWN'],
      },
    },
    provenance: {
      mode: 'DISABLED',
      evidence_environment: 'DETERMINISTIC_TEST',
      fixture_run_token: token,
    },
    idempotency_key: `goal-guidance-${token}-${label}`,
  }));
}

export function validGoalLogoutContinuation(session, ids, previous, baseline) {
  const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
  return (
    validGoalSession(session) &&
    ids?.token === session.token &&
    uuid.test(ids.owner || '') &&
    ids.goals?.length === 2 &&
    ids.goals.every(
      (g, i) =>
        uuid.test(g.id) && isDeepStrictEqual(g.payload, syntheticGoalSpecs(session.token)[i]),
    ) &&
    ids.goals[0].id !== ids.goals[1].id &&
    previous?.token === session.token &&
    previous.status === 'FAIL' &&
    previous.browser_closed === true &&
    previous.checks?.length === 6 &&
    previous.checks.slice(0, 5).every((c) => c.status === 'PASS') &&
    previous.checks[5].status === 'FAIL' &&
    previous.stage ===
      '1440: real logout makes A inaccessible; fresh context sign-in restores URL scope plus saved values' &&
    baseline?.database === session.database &&
    baseline.instance_id === goalInstance &&
    baseline.marker_verified === true &&
    baseline.read_only === true &&
    baseline.goals?.length === 2 &&
    baseline.goals.every((g, i) => g.id === ids.goals[i].id && g.owner_id === ids.owner)
  );
}
export function goalGuidancePath(p, method) {
  if (method === 'POST')
    return (
      /^\/api\/v1\/auth\/(setup-owner|login|logout)$/.test(p) ||
      p === '/api/v1/intelligence/business-agent/goals' ||
      /^\/api\/v1\/commerce-journeys\/[a-f0-9-]+\/context-confirmation$/.test(p)
    );
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) return false;
  if (!p.startsWith('/api/') && !p.startsWith('/__qa/')) return !p.startsWith('/health');
  return (
    p === '/__qa/witness' ||
    /^\/api\/v1\/auth\/(setup-status|me)$/.test(p) ||
    [
      '/api/v1/settings',
      '/api/v1/dashboard/summary',
      '/api/v1/marketplaces/accounts',
      '/api/v1/inventory',
      '/api/v1/orders',
      '/api/v1/financial/summary',
      '/api/v1/operations/action-center/briefing',
    ].includes(p) ||
    /^\/api\/v1\/brands(?:\/active)?$/.test(p) ||
    p === '/api/v1/system/maintenance' ||
    p === '/api/v1/intelligence/external/policy' ||
    /^\/api\/v1\/intelligence\/business-agent\/(capabilities|goals(?:\/[^/]+(?:\/(?:plan|runs\/latest))?)?)$/.test(
      p,
    ) ||
    /^\/api\/v1\/commerce-journeys\/(active|[^/]+)$/.test(p)
  );
}
export function safeGoalGuidancePayload(p, body, token) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  if (!/^[a-f0-9]{16}$/.test(token || '')) return false;
  if (p === '/api/v1/intelligence/business-agent/goals') {
    return syntheticGoalSpecs(token).some((spec) => isDeepStrictEqual(spec, body));
  }
  if (/^\/api\/v1\/commerce-journeys\/[a-f0-9-]+\/context-confirmation$/.test(p)) {
    return syntheticGoalSpecs(token).some((spec) =>
      isDeepStrictEqual({ confirmed: true, ...spec.structured_goal.commerce_context }, body),
    );
  }
  return /^\/api\/v1\/auth\/(setup-owner|login|logout)$/.test(p);
}
export const goalBootstrap = buildPersistedBootstrap('GOAL_GUIDANCE');
export const goalProbe = buildPersistedProbe(
  String.raw`
                ids = json.loads((folder/'fixture-ids.json').read_text())
                assert ids['token'] == token and len(ids['goals']) == 2
                rows = c.execute(text('select id,owner_id,raw_goal,structured_goal,provenance,status,idempotency_key,created_at,updated_at from intelligence_business_agent_goals order by created_at,id')).mappings().all()
                assert len(rows) == 2 and c.scalar(text('select count(*) from users')) == 1
                assert c.scalar(text("select count(*) from pg_constraint where conname='ck_users_single_owner'")) == 1
                assert str(rows[0]['id']) == ids['goals'][0]['id'] and str(rows[1]['id']) == ids['goals'][1]['id']
                assert rows[0]['created_at'] < rows[1]['created_at']
                snapshots = []
                for row, expected_goal in zip(rows, ids['goals']):
                    expected = expected_goal['payload']
                    structured, provenance = row['structured_goal'], row['provenance']
                    assert str(row['owner_id']) == ids['owner'] and row['status'] == 'DRAFT'
                    assert row['raw_goal'] == expected['raw_goal'] and row['idempotency_key'] == expected['idempotency_key']
                    for field in ['marketplace','category','capital','currency','supplier_price','constraints','commerce_context']:
                        assert structured[field] == expected['structured_goal'][field]
                    assert structured['supplier_price'] is None
                    for key,value in expected['provenance'].items(): assert provenance[key] == value
                    confirmed = bool(provenance.get('commerce_context_confirmed'))
                    assert confirmed == (mode == 'readback' and str(row['id']) == ids['goals'][0]['id'])
                    if confirmed: assert provenance['commerce_context_source'] == 'USER_CONFIRMED'
                    snapshots.append({**dict(row),'id':str(row['id']),'owner_id':str(row['owner_id']),
                        'created_at':row['created_at'].isoformat(),'updated_at':row['updated_at'].isoformat()})
                zero = {}
                for table in ['intelligence_business_agent_plans','intelligence_business_agent_runs','intelligence_business_agent_approvals','marketplace_accounts','products','intelligence_product_opportunities','intelligence_suppliers','catalog_listing_drafts']:
                    zero[table] = c.scalar(text('select count(*) from '+table))
                    assert zero[table] == 0
                if mode == 'readback':
                    before = json.loads((folder/'baseline-proof.json').read_text())['goals']
                    assert snapshots[1] == before[1]
                    assert snapshots[0]['created_at'] == before[0]['created_at']
                    assert snapshots[0]['updated_at'] > before[0]['updated_at']
                    assert snapshots[0]['structured_goal'] == before[0]['structured_goal']
                    assert snapshots[0]['raw_goal'] == before[0]['raw_goal']
                base.update(goals=snapshots,single_owner=True,creation_order='A_BEFORE_B',
                    url_selection_is_not_persisted=True,zero_counts=zero,synthetic=True)
`,
  String.raw`
    assert session['purpose'] == 'SELECTED_GOAL_GUIDANCE' and session['phase'] == 'GOAL_GUIDANCE'
    assert session['synthetic'] is True and session['provider_mode'] == 'DISABLED'
    assert session['database'] == 'vayujit_qa'+session['token']+'_test'
    assert session['attestation']['instance_id'] == guard.manifest['instance_id']
    assert session['attestation']['container_id'] == guard.manifest['container_id']
`,
  `    assert guard.manifest['instance_id'] == '${goalInstance}'`,
);
