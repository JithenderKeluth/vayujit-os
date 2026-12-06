import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { RecordedQuoteInputComponent } from './recorded-quote-input.component';
import { SavedQuoteComparison } from './saved-quote-comparison';

describe('Exact recorded Economics input', () => {
  let view: ReturnType<typeof TestBed.createComponent<RecordedQuoteInputComponent>>;
  let http: HttpTestingController;
  const detail = () => ({
    context: { id: 'ctx-a', product_id: 'product-a', version: 2 },
    quotes: [],
  });
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RecordedQuoteInputComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    view = TestBed.createComponent(RecordedQuoteInputComponent);
    view.componentRef.setInput('contextId', 'ctx-a');
    view.detectChanges();
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  async function load() {
    const pending = view.componentInstance.load();
    http.expectOne((r) => r.url.endsWith('/contexts/ctx-a')).flush(detail());
    await pending;
  }
  function source() {
    // Component submission behavior; actual source/normalization guard covered by the browser adapter.
    view.componentInstance.saved.set({
      id: 'comparison-a',
      freshness: { status: 'CURRENT', reasons: [] },
      payload: {
        projection: {
          rows: [{ quote_id: 'quote-a', version: 4 }],
          recorded_price_comparison: { rows: [{ quote_id: 'quote-a', eligible: true }] },
        },
      },
    } as unknown as SavedQuoteComparison);
    view.componentInstance.quoteId = 'quote-a';
    view.componentInstance.confirmed = true;
  }
  it('does not claim a checked source or issue a request automatically', () => {
    http.expectNone(() => true);
    expect(view.nativeElement.textContent).toContain('Linkage has not been checked');
  });
  it('requires the exact requested context, never another product fallback', async () => {
    const pending = view.componentInstance.load();
    http
      .expectOne((r) => r.url.endsWith('/contexts/ctx-a'))
      .flush({ ...detail(), context: { ...detail().context, id: 'other' } });
    await pending;
    expect(view.componentInstance.detail()).toBeNull();
    expect(view.componentInstance.error()).toContain('no other product');
  });
  it('discards a late context response after navigation', async () => {
    const pending = view.componentInstance.load();
    const req = http.expectOne((r) => r.url.endsWith('/contexts/ctx-a'));
    view.componentRef.setInput('contextId', 'ctx-b');
    view.detectChanges();
    req.flush(detail());
    await pending;
    expect(view.componentInstance.detail()).toBeNull();
  });
  it('requires explicit confirmation and never chooses cheapest automatically', async () => {
    await load();
    source();
    view.componentInstance.confirmed = false;
    await view.componentInstance.save();
    http.expectNone((r) => r.method === 'POST');
  });
  it('preserves exact references and zero override, then reloads server history', async () => {
    await load();
    source();
    const c = view.componentInstance;
    c.overridePrice = '0';
    c.overrideReason = 'Explicit seller scenario';
    const pending = c.save();
    const req = http.expectOne((r) => r.method === 'POST');
    expect(req.request.body.recorded_source).toEqual({
      comparison_id: 'comparison-a',
      quote_version: 4,
      expected_context_version: 2,
      confirmed: true,
      supersedes_input_id: null,
      unit_price_override: '0',
      override_reason: 'Explicit seller scenario',
    });
    req.flush({ quote: { context_id: 'ctx-a', supplier_quote_id: 'quote-a' } });
    await Promise.resolve();
    await Promise.resolve();
    http.expectOne((r) => r.url.endsWith('/contexts/ctx-a')).flush(detail());
    await pending;
    expect(c.message()).toContain('No commercial approval');
    expect(c.confirmed).toBe(false);
  });
  it('reuses the same action key after an unconfirmed transient save failure', async () => {
    await load();
    source();
    const c = view.componentInstance;
    let pending = c.save();
    const first = http.expectOne((r) => r.method === 'POST');
    const key = String(first.request.body.idempotency_key);
    first.flush({}, { status: 503, statusText: 'Unavailable' });
    await pending;
    pending = c.save();
    const retry = http.expectOne((r) => r.method === 'POST');
    expect(retry.request.body.idempotency_key).toBe(key);
    retry.flush({}, { status: 409, statusText: 'Conflict' });
    await pending;
    expect(c.message()).toBe('');
    expect(c.error()).toContain('Refresh input linkage');
  });
  for (const state of ['STALE', 'UNKNOWN'] as const)
    it(`blocks import of ${state} comparison`, async () => {
      await load();
      source();
      view.componentInstance.saved.update((s) => ({
        ...s!,
        freshness: { status: state, reasons: ['Source unavailable'] },
      }));
      await view.componentInstance.save();
      http.expectNone((r) => r.method === 'POST');
    });
  it('missing comparison gives actionable uncertainty without substituting another', async () => {
    await load();
    const c = view.componentInstance;
    c.comparisonId = 'missing';
    const pending = c.review();
    http
      .expectOne((r) => r.url.endsWith('/comparison-snapshots/missing'))
      .flush({}, { status: 404, statusText: 'Missing' });
    await pending;
    expect(c.saved()).toBeNull();
    expect(c.error()).toContain('no alternative');
  });
});
