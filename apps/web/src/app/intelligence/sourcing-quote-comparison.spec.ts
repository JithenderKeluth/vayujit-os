import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { CommerceJourneyContextComponent } from '../commerce-journey-context.component';
import { IntelligenceService } from './intelligence.service';
import { SourcingWorkspaceComponent } from './sourcing-workspace.component';
import { legacyQuoteComparison, legacyQuoteDimensions } from './legacy-quote-comparison';

@Component({ selector: 'app-commerce-journey-context', template: '' })
class JourneyStub {}
const response = (id = 'rfq-a') => ({
  comparison_version: 'legacy-quote-integrity-v1',
  rfq_id: id,
  comparable: false,
  ranking_eligible: false,
  best_quote_id: null,
  ranking: [],
  status: 'NEEDS_EVIDENCE',
  reasons: ['Legacy price basis is unknown.'],
  requested_quantity: { value: '100', requirement_version: 1 },
  rows: [
    {
      quote_id: 'q-a',
      quote_reference: 'Synthetic quote',
      supplier_id: 'source-a',
      version: 1,
      eligibility: 'INCOMPLETE',
      ranking_eligible: false,
      normalized: { status: 'NOT_PERFORMED', unit_price: null },
      original: { unit_price: '12345678901234.5678', currency: 'INR' },
      dimensions: legacyQuoteDimensions.map((key) => ({
        key,
        label: key,
        state: 'UNKNOWN',
        reason: 'No authoritative legacy link is recorded.',
      })),
    },
  ],
});
describe('Legacy comparison presentation guard', () => {
  it('retains exact original decimal strings and unknown dimensions without normalized arithmetic', () => {
    const input = response(),
      before = JSON.stringify(input),
      r = legacyQuoteComparison(input, 'rfq-a');
    expect(r?.rows[0].original.unit_price).toBe('12345678901234.5678');
    expect(JSON.stringify(input)).toBe(before);
    expect(r?.comparable).toBe(false);
  });
  for (const [name, change] of [
    [
      'old currency-only result',
      (v: ReturnType<typeof response>) => {
        v.comparison_version = 'old';
      },
    ],
    [
      'wrong RFQ',
      (v: ReturnType<typeof response>) => {
        v.rfq_id = 'other';
      },
    ],
    [
      'contradictory comparable',
      (v: ReturnType<typeof response>) => {
        v.comparable = true;
      },
    ],
    [
      'missing dimensions',
      (v: ReturnType<typeof response>) => {
        v.rows[0].dimensions = [];
      },
    ],
    [
      'ranking permitted',
      (v: ReturnType<typeof response>) => {
        v.ranking_eligible = true;
      },
    ],
  ] as const) {
    it(`rejects ${name} instead of displaying a comparable claim`, () => {
      const v = response();
      change(v);
      expect(legacyQuoteComparison(v, 'rfq-a')).toBeNull();
    });
  }
});
describe('Scoped comparison read', () => {
  let view: ReturnType<typeof TestBed.createComponent<SourcingWorkspaceComponent>>;
  const params = new BehaviorSubject(convertToParamMap({}));
  const service = {
    sourcingOverview: vi.fn(),
    sourcingRequirements: vi.fn(),
    sourcingRFQs: vi.fn(),
    sourcingQuotes: vi.fn(),
    compareSourcingQuotes: vi.fn(),
    createSourcingQuote: vi.fn(),
  };
  beforeEach(async () => {
    TestBed.resetTestingModule();
    params.next(convertToParamMap({}));
    service.sourcingOverview.mockResolvedValue({});
    service.sourcingRequirements.mockResolvedValue({ items: [] });
    service.sourcingRFQs.mockResolvedValue({ items: [] });
    service.sourcingQuotes.mockResolvedValue({ items: [] });
    service.compareSourcingQuotes.mockReset().mockResolvedValue(response());
    service.createSourcingQuote.mockReset().mockResolvedValue({ id: 'quote-new' });
    await TestBed.configureTestingModule({
      imports: [SourcingWorkspaceComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: IntelligenceService, useValue: service },
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: params, snapshot: { queryParamMap: params.value } },
        },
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
    view.componentInstance.savedRFQs.set([{ id: 'rfq-a' }, { id: 'rfq-b' }]);
    view.componentInstance.rfqId.set('rfq-a');
  });
  it('renders per-dimension limitations and an explicit original price, without a winner', async () => {
    await view.componentInstance.reviewComparability();
    view.detectChanges();
    const root = view.nativeElement as HTMLElement;
    expect(service.compareSourcingQuotes).toHaveBeenCalledWith('rfq-a');
    expect(root.textContent).toContain('12345678901234.5678');
    expect(root.textContent).toContain('No normalized price or conversion');
    expect(root.textContent).toContain('HUMAN selection does not make');
    expect(root.querySelector('[aria-label="Quote comparability result"]')).not.toBeNull();
  });
  it('missing RFQ cannot initiate a read', async () => {
    view.componentInstance.rfqId.set('');
    await view.componentInstance.reviewComparability();
    expect(service.compareSourcingQuotes).not.toHaveBeenCalled();
  });
  function prepareTerms() {
    const c = view.componentInstance;
    c.supplierOptions.set([{ id: 'supplier-a', name: 'Synthetic' }]);
    Object.assign(c.quote, {
      supplier_id: 'supplier-a',
      quote_reference: 'Synthetic source',
      unit_price: '10.1001',
      moq: 50,
    });
    c.explicitTerms = true;
    Object.assign(c.commercialTerms, {
      unit: 'PIECE',
      pack_size: 1,
      pricing: 'TIERS',
      freight: 'EXCLUDED',
      incoterm: 'EXW',
      delivery_basis: 'Synthetic pickup A',
      lead_time_days: 5,
      source_note: 'Synthetic quote evidence',
    });
    c.quoteTiers.splice(
      0,
      c.quoteTiers.length,
      { quantity: 100, amount: '10.1001' },
      { quantity: 500, amount: '8.0000' },
    );
    return c;
  }
  it('saves exact commercial strings and explicit expected version, then invalidates old comparison', async () => {
    const c = prepareTerms();
    c.quotes.set([{ id: 'old', supplier_id: 'supplier-a', version: 2 }]);
    await c.reviewComparability();
    await c.createQuote();
    const [body] = service.createSourcingQuote.mock.calls[0] as [Record<string, unknown>];
    expect(body['unit_price']).toBe('10.1001');
    expect(body['expected_previous_version']).toBe(2);
    expect(body['commercial_terms']).toMatchObject({
      unit: 'PIECE',
      pack_size: 1,
      price_tiers: [
        { quantity: 100, amount: '10.1001' },
        { quantity: 500, amount: '8.0000' },
      ],
    });
    expect(c.comparison()).toBeNull();
    expect(c.scenario.inputs.unit_supplier_price).toBeNull();
  });
  it('exact content uses a stable idempotency key after quote refresh changes the precondition', async () => {
    const c = prepareTerms();
    await c.createQuote();
    c.quotes.set([{ id: 'saved', supplier_id: 'supplier-a', version: 1 }]);
    await c.createQuote();
    const [a] = service.createSourcingQuote.mock.calls[0] as [Record<string, unknown>];
    const [b] = service.createSourcingQuote.mock.calls[1] as [Record<string, unknown>];
    expect(a['idempotency_key']).toBe(b['idempotency_key']);
    expect(a['expected_previous_version']).toBe(0);
    expect(b['expected_previous_version']).toBe(1);
  });
  it('typed form reveals named controls and no unannounced implicit conversion', async () => {
    prepareTerms();
    view.detectChanges();
    await view.whenStable();
    view.detectChanges();
    const root = view.nativeElement as HTMLElement;
    expect(root.querySelector('[name="terms-source"]')?.closest('label')?.textContent).toContain(
      'evidence reference',
    );
    expect(root.querySelector('[name="tier-amount-0"]')?.getAttribute('type')).toBe('text');
    expect(root.textContent).toContain('No pack conversion or FX occurs');
  });
  for (const status of [409, 422, 503])
    it(`quote save ${status} remains an explicit error without normalized success`, async () => {
      const c = prepareTerms();
      service.createSourcingQuote.mockRejectedValue(new HttpErrorResponse({ status }));
      await c.createQuote();
      expect(c.error()).toContain(
        status === 409
          ? 'changed'
          : status === 422
            ? 'tier thresholds'
            : 'could not be completed safely',
      );
      expect(c.comparison()).toBeNull();
    });
  it('old or wrong-context response is a specific safe error, not a success', async () => {
    service.compareSourcingQuotes.mockResolvedValue(response('other'));
    await view.componentInstance.reviewComparability();
    expect(view.componentInstance.comparison()).toBeNull();
    expect(view.componentInstance.comparisonError()).toContain('could not be established safely');
  });
  for (const status of [404, 503])
    it(`read error ${status} does not retain previous comparison`, async () => {
      await view.componentInstance.reviewComparability();
      service.compareSourcingQuotes.mockRejectedValue(new HttpErrorResponse({ status }));
      await view.componentInstance.reviewComparability();
      expect(view.componentInstance.comparison()).toBeNull();
      expect(view.componentInstance.comparisonError()).toContain(
        status === 404 ? 'unavailable in the current owner' : 'could not be established safely',
      );
    });
  it('duplicate in-flight reads are suppressed', async () => {
    let resolve!: (v: ReturnType<typeof response>) => void;
    service.compareSourcingQuotes.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const p = view.componentInstance.reviewComparability();
    await view.componentInstance.reviewComparability();
    expect(service.compareSourcingQuotes).toHaveBeenCalledTimes(1);
    resolve(response());
    await p;
    expect(view.componentInstance.comparisonLoading()).toBe(false);
  });
  it('query-only RFQ navigation invalidates the old in-flight comparison', async () => {
    let resolve!: (v: ReturnType<typeof response>) => void;
    service.compareSourcingQuotes.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const pending = view.componentInstance.reviewComparability();
    params.next(convertToParamMap({ rfq_id: 'rfq-b' }));
    await vi.waitFor(() => {
      expect(view.componentInstance.rfqId()).toBe('rfq-b');
    });
    resolve(response());
    await pending;
    expect(view.componentInstance.comparison()).toBeNull();
    expect(view.componentInstance.comparisonLoading()).toBe(false);
  });
  for (const outcome of ['success', 'error'])
    it(`RFQ switch rejects delayed old ${outcome}`, async () => {
      let resolve!: (v: ReturnType<typeof response>) => void, reject!: (e: Error) => void;
      service.compareSourcingQuotes.mockReturnValue(
        new Promise((r, j) => {
          resolve = r;
          reject = j;
        }),
      );
      const pending = view.componentInstance.reviewComparability();
      await view.componentInstance.selectRFQ('rfq-b');
      if (outcome === 'success') resolve(response());
      else reject(new Error('old failure'));
      await pending;
      expect(view.componentInstance.rfqId()).toBe('rfq-b');
      expect(view.componentInstance.comparison()).toBeNull();
      expect(view.componentInstance.comparisonError()).toBe('');
      expect(view.componentInstance.comparisonLoading()).toBe(false);
    });
});
