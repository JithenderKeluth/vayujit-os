import { makeFixture } from './seller-handoff-offline-fixture.mjs';
export const goalIds = {
  a: '20000000-0000-4000-8000-000000000001',
  b: '20000000-0000-4000-8000-000000000002',
};
export function makeGoalFixture() {
  const base = makeFixture(),
    now = '2026-11-18T00:00:00Z';
  const goals = [
    ['b', 'Outdoor storage'],
    ['a', 'Home organization'],
  ].map(([key, category]) => ({
    id: goalIds[key],
    raw_goal: `[QA SYNTHETIC] Goal ${key.toUpperCase()} — ${category}`,
    status: 'DRAFT',
    structured_goal: {
      marketplace: key === 'a' ? 'AMAZON_IN' : 'FLIPKART_IN',
      category,
      capital: key === 'a' ? 300000 : 100000,
      currency: 'INR',
      commerce_context: {
        marketplace: key === 'a' ? 'AMAZON_IN' : 'FLIPKART_IN',
        budget_amount: key === 'a' ? 300000 : 100000,
        currency: 'INR',
        constraints: ['Synthetic fixture only; supplier price unknown'],
      },
    },
    provenance: { mode: 'LOCAL_FIXTURE', evidence_environment: 'DETERMINISTIC_TEST' },
    assumptions: [],
    unresolved_questions: ['supplier price'],
    extraction_version: 'business-goal-v1',
    idempotency_key: 'qa-' + key,
    created_at: now,
    updated_at: now,
  }));
  const state = {
    requests: [],
    writes: [],
    denied: new Set(),
    failOnce: new Set(),
    delay: {},
    confirmed: new Set(),
    activeEmpty: false,
    activeFailure: false,
  };
  function journey(id) {
    const g = goals.find((x) => x.id === id);
    return {
      id,
      goal_id: id,
      status: 'NEEDS_REVIEW',
      stages: [
        {
          key: 'GOAL',
          label: 'Goal',
          status: 'IN_PROGRESS',
          route: '/intelligence/business-agent',
          entity_id: id,
        },
        {
          key: 'RESEARCH',
          label: 'Research',
          status: 'READY',
          route: '/intelligence/business-agent',
          entity_id: id,
        },
        ...[
          ['COMPARE', 'Compare', '/intelligence/product-opportunities'],
          ['SOURCE', 'Source', '/intelligence/sourcing'],
          ['VERIFY', 'Verify', '/intelligence/due-diligence'],
          ['ECONOMICS', 'Economics', '/intelligence/sourcing-economics'],
          ['DECIDE', 'Decide', '/intelligence/sourcing-economics'],
          ['LAUNCH', 'Launch', '/marketplaces/listings'],
        ].map(([key, label, route]) => ({ key, label, route, status: 'BLOCKED', entity_id: null })),
      ],
      completed_stage_count: 0,
      total_stage_count: 8,
      next_action: {
        code: 'REVIEW_PLAN',
        title: 'Review the research plan',
        detail: 'Turn this goal into a reviewable plan before research runs.',
        route: '/intelligence/business-agent',
        entity_id: id,
        human_controlled: true,
      },
      counts: {},
      context: {
        confirmed: state.confirmed.has(id),
        // Match the existing confirmation schema, not arbitrary category/budget aliases.
        values: { ...g.structured_goal.commerce_context },
      },
      context_confirmation: { required: !state.confirmed.has(id), source: 'PROPOSED' },
      trust: {
        mode: 'LOCAL_FIXTURE',
        label: 'Synthetic offline contract data — not live research.',
      },
      remaining_requirements: ['business_agent_plan', 'meaningful_product_evidence'],
      human_controlled: true,
    };
  }
  const response = (body, status = 200, delay = 0) => ({ body, status, delay });
  function handle(method, url, body) {
    const p = url.pathname.replace(/^\/api\/v1/, '');
    state.requests.push({ method, path: p, query: url.search });
    if (p.startsWith('/auth/')) return base.handle(method, url, body);
    if (!base.state.signedIn)
      return response({ detail: 'Synthetic fixture sign-in required' }, 401);
    if (method === 'GET' && p === '/intelligence/business-agent/goals') return response(goals);
    if (method === 'GET' && p === '/intelligence/business-agent/capabilities') return response([]);
    if (method === 'GET' && p === '/intelligence/external/policy')
      return response({
        provider: 'none',
        mode: 'DISABLED',
        status: 'DISABLED',
        search_enabled: false,
        read_only: true,
      });
    if (
      method === 'GET' &&
      /^\/intelligence\/business-agent\/goals\/[^/]+\/(plan|runs\/latest)$/.test(p)
    )
      return response(null);
    if (p === '/commerce-journeys/active' && method === 'GET')
      return state.activeFailure
        ? response({ detail: 'Synthetic failure' }, 503)
        : response({ journey: state.activeEmpty ? null : journey(goalIds.b) });
    const match = p.match(/^\/commerce-journeys\/([^/]+)(\/context-confirmation)?$/);
    if (match) {
      const id = match[1];
      if (!goals.some((g) => g.id === id) || state.denied.has(id))
        return response({ detail: 'Goal unavailable' }, 404);
      if (method === 'GET' && !match[2]) {
        if (state.failOnce.delete(id)) return response({ detail: 'Synthetic transient read' }, 503);
        return response({ journey: journey(id) }, 200, state.delay[id] || 0);
      }
      if (method === 'POST' && match[2] && body.confirmed === true) {
        const expected = journey(id).context.values;
        if (
          Object.keys(expected).some((k) => JSON.stringify(body[k]) !== JSON.stringify(expected[k]))
        )
          return response({ detail: 'Exact context required' }, 409);
        state.confirmed.add(id);
        state.writes.push({ operation: 'fixture_context_confirmation', goal_id: id });
        return response({ confirmed: true, journey: journey(id) });
      }
      return response({ detail: 'Mutation denied' }, 403);
    }
    return base.handle(method, url, body);
  }
  return { handle, state, goals, journey, base };
}
