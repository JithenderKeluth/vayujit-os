import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { EMPTY } from 'rxjs';
import { SourcingEconomicsWorkspaceComponent } from './sourcing-economics-workspace.component';
import { CommerceJourneyService } from '../commerce-journey.service';
import { vi } from 'vitest';

describe('SourcingEconomicsWorkspaceComponent', () => {
  async function handoff() {
    await TestBed.configureTestingModule({
      imports: [SourcingEconomicsWorkspaceComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: CommerceJourneyService, useValue: { active: vi.fn().mockResolvedValue(null) } },
      ],
    }).compileComponents();
    // Render controlled scope states without an asynchronous route bootstrap overwriting them.
    vi.spyOn(TestBed.inject(ActivatedRoute), 'queryParamMap', 'get').mockReturnValue(EMPTY);
    const fixture = TestBed.createComponent(SourcingEconomicsWorkspaceComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.opportunityId = 'opportunity-a';
    fixture.componentInstance.scopeLoading.set(false);
    return { fixture, component: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('opens the linked Product in Catalog, never the opportunity ID', async () => {
    const { fixture, component, root } = await handoff();
    component.selectedProductId = 'product-a';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const link = Array.from(root.querySelectorAll('a')).find((a) => a.textContent?.trim() === 'Open in Catalog');
    expect(link?.getAttribute('href')).toBe('/catalog/product-a');
    expect(root.textContent).toContain('not provider authorization or permission to publish');
  });

  it.each(['missing', 'loading', 'unavailable'])('has no Catalog action for %s product scope', async (state) => {
    const { fixture, component, root } = await handoff();
    component.selectedProductId = state === 'missing' ? null : 'old-product';
    component.scopeLoading.set(state === 'loading');
    component.scopeError.set(state === 'unavailable' ? 'Unavailable context' : '');
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('a[href^="/catalog/"]')).toBeNull();
    if (state === 'missing') {
      expect(root.textContent).toContain('No linked Catalog product is available');
      expect(root.querySelector('a[href="/intelligence/product-opportunities/opportunity-a"]')).not.toBeNull();
    }
  });

  it('hides the old Catalog href during scope revalidation and opens only the refreshed Product', async () => {
    const { fixture, component, root } = await handoff();
    component.selectedProductId = 'product-a';
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('a[href="/catalog/product-a"]')).not.toBeNull();
    component.scopeLoading.set(true);
    fixture.detectChanges();
    expect(root.querySelector('a[href^="/catalog/"]')).toBeNull();
    component.selectedProductId = 'product-b';
    component.scopeLoading.set(false);
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(root.querySelector('a[href="/catalog/product-a"]')).toBeNull();
    expect(root.querySelector('a[href="/catalog/product-b"]')).not.toBeNull();
  });

  it('renders evidence-first input guidance and keeps unknown distinct from zero', async () => {
    await TestBed.configureTestingModule({
      imports: [SourcingEconomicsWorkspaceComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(SourcingEconomicsWorkspaceComponent);
    // Initialize route state before supplying the restored-context render fixture.
    fixture.detectChanges();
    fixture.componentInstance.context.set({
      id: 'context-1',
      status: 'ready',
      base_currency: 'USD',
      target_quantity: 1,
      quantity_unit: 'unit',
    });
    fixture.componentInstance.snapshot.set({
      id: 'snapshot-1',
      version: 1,
      fingerprint: 'fingerprint-1',
      completeness: 'complete',
    });
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Sourcing economic inputs');
    expect(text).toContain('calculate a reproducible known-cost subtotal');
    expect(text).toContain('UNKNOWN is unavailable; it is never displayed as zero');
    expect(text).toContain('Freight snapshot ID (optional)');
    expect(text).toContain('no live carrier quote is fetched');
    expect(fixture.nativeElement.querySelector('[aria-label="Breadcrumb"]')).not.toBeNull();
    expect(fixture.nativeElement.innerHTML).not.toContain('<script');
  });

  it('uses a stable HUMAN decision idempotency key for the current journey context', async () => {
    await TestBed.configureTestingModule({
      imports: [SourcingEconomicsWorkspaceComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(SourcingEconomicsWorkspaceComponent);
    const component = fixture.componentInstance;
    component.journeyId = 'journey-1';
    component.opportunityId = 'opportunity-1';

    expect(component.decisionIdempotencyKey('keep_under_review')).toBe(
      'pr6c-ui-decision-journey-1-opportunity-1-KEEP_UNDER_REVIEW',
    );
    expect(component.decisionIdempotencyKey('keep_under_review')).toBe(
      component.decisionIdempotencyKey('keep_under_review'),
    );
    expect(component.decisionIdempotencyKey('proceed')).not.toBe(
      component.decisionIdempotencyKey('do_not_proceed'),
    );
  });

  it('does not present launch preparation as available while the canonical brief is blocked', async () => {
    await TestBed.configureTestingModule({
      imports: [SourcingEconomicsWorkspaceComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(SourcingEconomicsWorkspaceComponent);
    const component = fixture.componentInstance;
    component.decisionBrief.set({ decision_readiness: 'NEEDS_REVIEW' } as never);

    expect(component.decisionActionAvailable('PROCEED_TO_LAUNCH_PREPARATION')).toBe(false);
    expect(component.decisionActionAvailable('RESEARCH_FURTHER')).toBe(true);
  });

  it('explains a missing supplier evaluation without enabling a no-op brief action', async () => {
    await TestBed.configureTestingModule({
      imports: [SourcingEconomicsWorkspaceComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(SourcingEconomicsWorkspaceComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.opportunityId = 'product-a';
    component.supplierId = 'supplier-a';
    component.scopeLoading.set(false);
    fixture.detectChanges();
    const button = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((item) => item.textContent?.trim() === 'Load decision brief');
    expect(button?.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('A product-wide calculation will not be substituted');
    expect(fixture.nativeElement.querySelector('a[href*="#context-title"]')).not.toBeNull();
  });
});
