// One synthetic UI-contract fixture. Never connects/proxies to an application API or DB.
export const ids = {
  op: '10000000-0000-4000-8000-000000000001',
  product: '10000000-0000-4000-8000-000000000002',
  supplier: '10000000-0000-4000-8000-000000000003',
  assessment: '10000000-0000-4000-8000-000000000004',
  context: '10000000-0000-4000-8000-000000000005',
  brand: '10000000-0000-4000-8000-000000000006',
  draft: '10000000-0000-4000-8000-000000000007',
};
export function makeFixture() {
  const now = '2026-11-16T00:00:00Z';
  const brand = {
    id: ids.brand,
    name: '[QA SYNTHETIC] Handoff brand',
    slug: 'qa-handoff',
    status: 'active',
    is_active_context: true,
  };
  const product = {
    id: ids.product,
    brand_id: ids.brand,
    brand_name: brand.name,
    name: '[QA SYNTHETIC] Canvas organizer',
    slug: 'qa-canvas-organizer',
    sku: 'QA-HANDOFF-01',
    product_type: 'physical',
    description: 'Synthetic offline product. Not for sale.',
    short_description: 'Synthetic fixture',
    category: 'Home organization',
    tags: [],
    price_amount: null,
    price_currency: 'INR',
    compare_at_price_amount: null,
    cost_amount: null,
    tax_code: null,
    barcode: null,
    weight_value: null,
    weight_unit: null,
    inventory_tracking_enabled: false,
    inventory_quantity: 0,
    low_stock_threshold: 0,
    is_featured: false,
    status: 'draft',
    created_at: now,
    updated_at: now,
    archived_at: null,
    recent_audit_events: [],
  };
  const opportunity = {
    id: ids.op,
    owner_id: 'qa-owner',
    product_id: ids.product,
    brand_id: ids.brand,
    research_run_id: null,
    name: product.name,
    description: product.description,
    product_concept: product.name,
    category: product.category,
    subcategory: '',
    brand_strategy: '',
    target_marketplace: 'AMAZON_IN',
    target_region: 'IN',
    customer_segment: '',
    business_model: '',
    research_objective: 'Offline handoff regression',
    origin: 'manual',
    tags: [],
    notes: 'Synthetic only',
    lifecycle_status: 'draft',
    research_state: 'not_started',
    evidence_state: 'unknown',
    intelligence_profile: {},
    current_constraint_version_id: null,
    current_assessment_id: ids.assessment,
    created_at: now,
    updated_at: now,
    archived_at: null,
    constraints: [],
    assessments: [],
  };
  const supplier = {
    id: ids.supplier,
    display_name: '[QA SYNTHETIC] Offline supplier',
    aliases: [],
    identity: {
      state: 'UNCONFIRMED',
      rationale: 'Synthetic fixture only',
      supplier_ids: ['fixture-source'],
    },
    identity_state: 'UNCONFIRMED',
    confidence_score: 0,
    source_diversity_score: 0,
    freshness_status: 'UNKNOWN',
    source_diversity: {
      independent_source_count: 0,
      source_diversity_score: 0,
      provider_classes: [],
    },
    freshness: {
      overall: 'UNKNOWN',
      sources: [{ synthetic: true, external_id: 'fixture:handoff' }],
    },
    commercial: {},
    verification: [],
    capabilities: [],
    facilities: [],
    certifications: [],
    risk: { level: 'UNKNOWN', dimensions: [] },
    confidence: {},
    contradictions: [],
  };
  const operations = {
    canonical_supplier_count: 1,
    multi_source_supplier_count: 0,
    single_source_supplier_count: 1,
    conflict_count: 0,
    stale_supplier_count: 0,
    high_risk_count: 0,
    pending_review_count: 1,
    provider_coverage: [],
  };
  const state = {
    context: null,
    draft: null,
    requests: [],
    unexpected: [],
    writes: [],
    signedIn: false,
    catalogState: 'available', // Test-only fault injection on this one synthetic Product.
  };
  const response = (body, status = 200, headers = {}) => ({ body, status, headers });
  function handle(method, url, body) {
    const p = url.pathname.replace(/^\/api\/v1/, '');
    state.requests.push({ method, path: p, query: url.search });
    if (p === '/auth/setup-status' && method === 'GET') return response({ ownerExists: true });
    if (p === '/auth/login' && method === 'POST') {
      if (body.email !== 'offline@example.test' || body.password !== 'OfflineFixtureOnly!')
        return response({ detail: 'Fixture login rejected' }, 401);
      state.signedIn = true;
      return response({
        id: 'qa-owner',
        email: 'offline@example.test',
        full_name: 'QA SYNTHETIC OWNER',
        role: 'HUMAN',
        is_active: true,
      });
    }
    if (!state.signedIn) return response({ detail: 'Fixture authentication required' }, 401);
    if (p === '/auth/me' && method === 'GET')
      return response({
        id: 'qa-owner',
        email: 'offline@example.test',
        full_name: 'QA SYNTHETIC OWNER',
        role: 'HUMAN',
        is_active: true,
      });
    if (method === 'GET') {
      if (
        ['/marketplaces/accounts', '/marketplaces/listings', '/marketplaces/inventory'].includes(p)
      )
        return response([]);
      if (p === `/ai/seo/products/${ids.product}/channels`) return response([]);
      if (p === `/marketplaces/video/product/${ids.product}`) return response({ channels: [] });
      if (p === '/brands/active') return response(brand);
      if (p === '/brands')
        return response({ items: [brand], page: 1, page_size: 100, total: 1, pages: 1 });
      if (p === '/system/maintenance') return response({ enabled: false });
      if (p === '/commerce-journeys/active') return response({ journey: null }); // Valid saved selection with no active journey fallback.
      if (p === '/intelligence/product-opportunities') return response([opportunity]);
      if (p === '/intelligence/product-opportunities/research-results')
        return response({
          goal_id: null,
          goal_context: null,
          status: 'NO_RESULTS',
          summary: {
            total: 0,
            ready_for_comparison: 0,
            needs_more_research: 0,
            insufficient_evidence: 0,
          },
          candidates: [],
          selected_candidate_ids: [ids.op],
          human_selection: { provenance: 'HUMAN', count: 1 },
          research_execution: { run_count: 0, latest_status: null },
        });
      if (p === `/intelligence/product-opportunities/${ids.op}`) return response(opportunity);
      if (p === `/intelligence/product-opportunities/${ids.op}/decisions`)
        return response([
          {
            id: 'fixture-human-selection',
            opportunity_id: ids.op,
            assessment_id: ids.assessment,
            action: 'shortlist',
            rationale: 'HUMAN synthetic fixture selection; no commercial authorization',
            created_at: now,
          },
        ]);
      if (p === '/intelligence/suppliers/research-results') {
        if (url.searchParams.get('opportunity_id') !== ids.op)
          return response({ detail: 'Wrong opportunity' }, 404);
        return response({
          execution_mode: 'DISABLED',
          product_context: {
            opportunity_id: ids.op,
            product_id: state.catalogState === 'missing-reference' ? null : ids.product,
            product: product.name,
            category: product.category,
            marketplace: 'AMAZON_IN',
            market: 'IN',
            region: 'IN',
            lifecycle_status: 'draft',
          },
          research: null,
          suppliers: [supplier],
        });
      }
      if (p === '/intelligence/cross-marketplace/suppliers/operations') return response(operations);
      if (p === '/intelligence/cross-marketplace/suppliers') return response([supplier]);
      if (p === `/intelligence/cross-marketplace/suppliers/${ids.supplier}`)
        return response(supplier);
      if (p === '/intelligence/live-supplier-certification/policy')
        return response({
          policy_version: 'offline-contract-fixture',
          mode: 'DISABLED',
          provider: 'DISABLED',
          read_only: true,
          external_writes: false,
          ready: false,
          blockers: ['OFFLINE_FIXTURE_NO_PROVIDER_AUTHORIZATION'],
          max_bytes: 0,
          max_redirects: 0,
          timeout_seconds: 0,
        });
      if (
        [
          '/intelligence/live-supplier-certification/approvals',
          '/intelligence/live-supplier-certification/authorizations',
          '/intelligence/live-supplier-certification/runs',
        ].includes(p)
      )
        return response([]);
      if (p === `/intelligence/sourcing-economics/contexts/${ids.context}`)
        return state.context
          ? response({ context: state.context })
          : response({ detail: 'No saved context' }, 404);
      if (
        [`/catalog/products/${ids.product}`, `/catalog/products/${ids.product}/readiness`].includes(
          p,
        ) &&
        ['deleted', 'inaccessible'].includes(state.catalogState)
      )
        return response(
          {
            detail:
              state.catalogState === 'deleted' ? 'Product not found.' : 'Product unavailable.',
          },
          state.catalogState === 'deleted' ? 404 : 403,
        );
      if (p === `/catalog/products/${ids.product}`)
        return response({
          product,
          lineage: {
            source_kind: 'opportunity',
            opportunity_id: ids.op,
            assessment_id: ids.assessment,
            human_decision_id: 'fixture-human-selection',
            provenance_json: { synthetic: true, source: 'offline_contract_fixture' },
          },
          variants: [],
          images: [],
          supplier_associations: [],
          listing_drafts: state.draft ? [state.draft] : [],
        });
      if (p === `/catalog/products/${ids.product}/readiness`)
        return response({
          product_id: ids.product,
          readiness: 'BLOCKED',
          blockers: ['Product images and price are unknown'],
          next_actions: ['Review genuine product data'],
          external_publication: 'DISABLED_IN_PR_SOS_01',
        });
      if (p === `/catalog/products/${ids.product}/economics`)
        return response({
          product_id: ids.product,
          available: false,
          opportunity_id: ids.op,
          assessment_id: ids.assessment,
          projection: null,
          reason: 'No complete calculation; missing costs remain UNKNOWN.',
        });
      if (p === '/media') return response({ items: [], total: 0 });
    }
    if (method === 'POST' && p === '/intelligence/sourcing-economics/contexts') {
      if (
        body.product_opportunity_id !== ids.op ||
        body.product_id !== ids.product ||
        body.canonical_supplier_id !== ids.supplier
      )
        return response({ detail: 'Context mismatch' }, 409);
      state.context ??= { id: ids.context, status: 'DRAFT', ...body };
      state.writes.push({ operation: 'save_fixture_economic_context', body });
      return response({ context: state.context });
    }
    if (method === 'POST' && p === `/catalog/products/${ids.product}/listing-drafts`) {
      if (body.channel !== 'amazon_in') return response({ detail: 'Fixture channel denied' }, 422);
      state.draft ??= {
        id: ids.draft,
        product_id: ids.product,
        channel: 'amazon_in',
        title: product.name,
        description: product.description,
        bullets: [],
        category: product.category,
        attributes: {},
        image_refs: [],
        intended_price_amount: null,
        intended_currency: null,
        compliance: {},
        missing_fields: ['images', 'intended_price', 'currency', 'compliance_information'],
        validation_state: 'incomplete',
        readiness_state: 'BLOCKED',
        human_review_state: 'not_reviewed',
        status: 'incomplete',
        provenance_json: { synthetic: true, source: 'offline_contract_fixture' },
        version: 1,
        created_at: now,
        updated_at: now,
        archived_at: null,
      };
      state.writes.push({ operation: 'save_fixture_local_listing_draft', body });
      return response(state.draft);
    }
    if (method === 'PATCH' && p === `/catalog/listing-drafts/${ids.draft}`) {
      if (!state.draft || state.catalogState !== 'available')
        return response({ detail: 'Fixture draft unavailable' }, 404);
      if (body.version !== state.draft.version)
        return response({ detail: 'Stale fixture version' }, 409);
      // One explicit synthetic currency correction only; do not manufacture costs, images or compliance.
      if (
        body.intended_currency !== 'INR' ||
        body.title !== state.draft.title ||
        body.description !== state.draft.description ||
        body.category !== state.draft.category ||
        body.intended_price_amount !== null ||
        JSON.stringify(body.image_refs) !== '[]' ||
        JSON.stringify(body.compliance) !== '{}'
      )
        return response({ detail: 'Only the fixture currency correction is allowed' }, 422);
      state.draft = {
        ...state.draft,
        intended_currency: 'INR',
        version: state.draft.version + 1,
        missing_fields: ['images', 'intended_price', 'compliance_information'],
        human_review_state: 'not_reviewed',
        readiness_state: 'BLOCKED',
      };
      state.writes.push({ operation: 'save_fixture_local_draft_currency', body });
      return response(state.draft);
    }
    state.unexpected.push({ method, path: p });
    return response({ detail: 'Offline fixture default deny' }, 503);
  }
  return { ids, state, product, opportunity, supplier, handle };
}
