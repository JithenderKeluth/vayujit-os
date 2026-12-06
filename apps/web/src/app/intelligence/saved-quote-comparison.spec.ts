import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient, HttpErrorResponse } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { CommerceJourneyContextComponent } from '../commerce-journey-context.component';
import { IntelligenceService } from './intelligence.service';
import { SourcingWorkspaceComponent } from './sourcing-workspace.component';
import { savedQuoteComparison } from './saved-quote-comparison';
const ID = '00000000-0000-0000-0000-000000000101';
const CHILD = '00000000-0000-0000-0000-000000000102';
function projection() {
  return {
    comparison_version: 'legacy-quote-integrity-v1',
    rfq_id: 'rfq-a',
    comparable: false,
    ranking_eligible: false,
    best_quote_id: null,
    ranking: [],
    status: 'NO_QUOTES',
    reasons: ['No offers recorded'],
    requested_quantity: { value: '100', requirement_version: 1 },
    rows: [],
    evaluation_fingerprint: 'a'.repeat(64),
  };
}
function snapshot(id = ID) {
  return {
    id,
    owner_id: 'owner-a',
    product_id: 'product-a',
    rfq_id: 'rfq-a',
    version: 1,
    recompute_of: null as string | null,
    evaluated_at: '2026-11-19T00:00:00Z',
    created_at: '2026-11-19T00:00:01Z',
    freshness: { status: 'CURRENT', reasons: [] as string[] },
    payload: {
      schema_version: 'saved-recorded-comparison-v1',
      owner_id: 'owner-a',
      product_id: 'product-a',
      rfq: { id: 'rfq-a', version: 1, requirement_id: 'requirement-a', requirement_version: 1 },
      projection: projection(),
      snapshot_integrity: 'b'.repeat(64),
    },
  };
}
describe('Saved snapshot presentation contract', () => {
  it('preserves frozen input and allows a separate stale annotation', () => {
    const v = snapshot();
    v.freshness = { status: 'STALE', reasons: ['Quote changed'] };
    const body = JSON.stringify(v.payload);
    expect(savedQuoteComparison(v, 'product-a', 'rfq-a')?.freshness.status).toBe('STALE');
    expect(JSON.stringify(v.payload)).toBe(body);
  });
  for (const change of ['product', 'rfq', 'schema', 'integrity', 'time', 'projection', 'owner'])
    it(`rejects mismatched ${change} without another result`, () => {
      const v = snapshot();
      if (change === 'product') v.product_id = 'other';
      if (change === 'rfq') v.rfq_id = 'other';
      if (change === 'schema') v.payload.schema_version = 'other';
      if (change === 'integrity') v.payload.snapshot_integrity = '';
      if (change === 'time') v.evaluated_at = 'unknown';
      if (change === 'projection') v.payload.projection.rfq_id = 'other';
      if (change === 'owner') v.payload.owner_id = 'other';
      expect(savedQuoteComparison(v, 'product-a', 'rfq-a')).toBeNull();
    });
});
@Component({ selector: 'app-commerce-journey-context', template: '' })
class JourneyStub {}
describe('Explicit saved comparison workflow', () => {
  let view: ReturnType<typeof TestBed.createComponent<SourcingWorkspaceComponent>>;
  const service = {
    sourcingOverview: vi.fn(),
    sourcingRequirements: vi.fn(),
    sourcingRFQs: vi.fn(),
    sourcingQuotes: vi.fn(),
    compareSourcingQuotes: vi.fn(),
    saveSourcingComparison: vi.fn(),
    sourcingComparisonHistory: vi.fn(),
    sourcingComparisonSnapshot: vi.fn(),
  };
  beforeEach(async () => {
    TestBed.resetTestingModule();
    for (const fn of Object.values(service)) fn.mockReset();
    service.sourcingOverview.mockResolvedValue({});
    service.sourcingRequirements.mockResolvedValue({ items: [] });
    service.sourcingRFQs.mockResolvedValue({ items: [] });
    service.sourcingQuotes.mockResolvedValue({ items: [] });
    service.compareSourcingQuotes.mockResolvedValue(projection());
    service.saveSourcingComparison.mockResolvedValue(snapshot());
    service.sourcingComparisonSnapshot.mockResolvedValue(snapshot());
    service.sourcingComparisonHistory.mockResolvedValue({
      items: [
        {
          id: ID,
          rfq_id: 'rfq-a',
          product_id: 'product-a',
          version: 1,
          evaluated_at: snapshot().evaluated_at,
        },
      ],
    });
    await TestBed.configureTestingModule({
      imports: [SourcingWorkspaceComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: IntelligenceService, useValue: service },
      ],
    })
      .overrideComponent(SourcingWorkspaceComponent, {
        remove: { imports: [CommerceJourneyContextComponent] },
        add: { imports: [JourneyStub] },
      })
      .compileComponents();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    view = TestBed.createComponent(SourcingWorkspaceComponent);
    await view.whenStable();
    const c = view.componentInstance;
    c.scopeError.set('');
    c.requirement.product_id = 'product-a';
    c.savedRFQs.set([
      { id: 'rfq-a', version: 1 },
      { id: 'rfq-b', version: 1 },
    ]);
    c.rfqId.set('rfq-a');
  });
  it('save is unavailable without a reviewed fingerprint and exact saved version', async () => {
    const c = view.componentInstance;
    expect(c.canSaveComparison()).toBe(false);
    await c.saveCurrentComparison();
    expect(service.saveSourcingComparison).not.toHaveBeenCalled();
    await c.reviewComparability();
    c.savedRFQs.set([{ id: 'rfq-a' }]);
    expect(c.canSaveComparison()).toBe(false);
  });
  it('saves exact identity and stable key on repeated clicks without changing calculations', async () => {
    const c = view.componentInstance;
    await c.reviewComparability();
    await c.saveCurrentComparison();
    await c.saveCurrentComparison();
    const [rfq, body] = service.saveSourcingComparison.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    const [, again] = service.saveSourcingComparison.mock.calls[1] as [
      string,
      Record<string, unknown>,
    ];
    expect(rfq).toBe('rfq-a');
    expect(body).toMatchObject({
      product_id: 'product-a',
      expected_rfq_version: 1,
      expected_evaluation_fingerprint: 'a'.repeat(64),
      recompute_of: null,
    });
    expect(body['idempotency_key']).toBe(again['idempotency_key']);
    expect(c.savedComparison()?.id).toBe(ID);
    expect(c.scenario.inputs.unit_supplier_price).toBeNull();
  });
  it('duplicate in-flight save is suppressed', async () => {
    const c = view.componentInstance;
    await c.reviewComparability();
    let resolve!: (v: ReturnType<typeof snapshot>) => void;
    service.saveSourcingComparison.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const pending = c.saveCurrentComparison();
    await c.saveCurrentComparison();
    expect(service.saveSourcingComparison).toHaveBeenCalledTimes(1);
    resolve(snapshot());
    await pending;
  });
  it('recompute only prepares a preview; a separate explicit save creates a child', async () => {
    const c = view.componentInstance;
    c.savedComparison.set(savedQuoteComparison(snapshot(), 'product-a', 'rfq-a'));
    await c.recomputeSavedComparison();
    expect(service.saveSourcingComparison).not.toHaveBeenCalled();
    expect(c.recomputeParent()).toBe(ID);
    const child = snapshot(CHILD);
    child.recompute_of = ID;
    service.saveSourcingComparison.mockResolvedValue(child);
    await c.saveCurrentComparison();
    const [, body] = service.saveSourcingComparison.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(body['recompute_of']).toBe(ID);
    expect(c.savedComparison()?.id).toBe(CHILD);
  });
  for (const status of [409, 503])
    it(`save ${status} remains explicit uncertainty and retains retry identity`, async () => {
      const c = view.componentInstance;
      await c.reviewComparability();
      service.saveSourcingComparison.mockRejectedValue(new HttpErrorResponse({ status }));
      await c.saveCurrentComparison();
      expect(c.savedComparison()).toBeNull();
      expect(c.savedComparisonError()).toContain(
        status === 409 ? 'dependencies' : 'not confirmed saved',
      );
    });
  it('missing snapshot clears previous display instead of substituting old history', async () => {
    const c = view.componentInstance;
    c.savedComparison.set(savedQuoteComparison(snapshot(), 'product-a', 'rfq-a'));
    service.sourcingComparisonSnapshot.mockRejectedValue(new HttpErrorResponse({ status: 404 }));
    await c.openSavedComparison(CHILD);
    expect(c.savedComparison()).toBeNull();
    expect(c.savedComparisonError()).toContain('No other Product or version');
  });
  it('missing version evidence gives a repair prerequisite instead of a futile save loop', async () => {
    const c = view.componentInstance;
    await c.reviewComparability();
    service.saveSourcingComparison.mockRejectedValue(
      new HttpErrorResponse({
        status: 409,
        error: { detail: { code: 'QUOTE_VERSION_EVIDENCE_UNAVAILABLE' } },
      }),
    );
    await c.saveCurrentComparison();
    expect(c.savedComparisonError()).toContain('new explicit quote version');
    expect(c.savedComparison()).toBeNull();
  });
  it('RFQ switch ignores delayed saved read and stale errors', async () => {
    const c = view.componentInstance;
    let resolve!: (v: ReturnType<typeof snapshot>) => void;
    service.sourcingComparisonSnapshot.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const pending = c.openSavedComparison(ID);
    await c.selectRFQ('rfq-b');
    resolve(snapshot());
    await pending;
    expect(c.savedComparison()).toBeNull();
    expect(c.rfqId()).toBe('rfq-b');
  });
  it('wrong-product history is rejected rather than opening the first row', async () => {
    const c = view.componentInstance;
    service.sourcingComparisonHistory.mockResolvedValue({
      items: [
        {
          id: ID,
          rfq_id: 'rfq-a',
          product_id: 'other',
          version: 1,
          evaluated_at: snapshot().evaluated_at,
        },
      ],
    });
    await c.loadComparisonHistory();
    expect(c.comparisonHistory()).toEqual([]);
    expect(c.savedComparisonError()).toContain('not an empty result');
  });
  it('frozen decisions, freshness disclaimer and named actions render without an approval', () => {
    const c = view.componentInstance;
    c.savedComparison.set(savedQuoteComparison(snapshot(), 'product-a', 'rfq-a'));
    view.detectChanges();
    const el = view.nativeElement as HTMLElement;
    expect(el.querySelector('[aria-label="Frozen saved comparison"]')?.textContent).toContain(
      'NO_QUOTES',
    );
    expect(el.textContent).toContain('not continuously');
    expect(el.textContent).toContain('Recompute as a new comparison');
    expect(service.saveSourcingComparison).not.toHaveBeenCalled();
  });
});
