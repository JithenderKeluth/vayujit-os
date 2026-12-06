import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { CommerceJourneyContextComponent } from './commerce-journey-context.component';
import { CommerceJourneyService } from './commerce-journey.service';
import type { CommerceJourney } from './commerce-journey.types';
import { commerceGoalParams } from './commerce-action-context';

const A = '20000000-0000-4000-8000-000000000001';
const B = '20000000-0000-4000-8000-000000000002';
function journey(id: string): CommerceJourney {
  return {
    id,
    goal_id: id,
    status: 'NEEDS_REVIEW',
    stages: [
      {
        key: 'GOAL',
        label: 'Goal',
        status: 'COMPLETED',
        route: '/intelligence/business-agent',
        entity_id: id,
      },
      {
        key: 'RESEARCH',
        label: 'Research',
        status: 'NEEDS_REVIEW',
        route: '/intelligence/business-agent',
        entity_id: id,
      },
    ],
    completed_stage_count: 1,
    total_stage_count: 8,
    next_action: {
      code: 'REVIEW_RESEARCH',
      title: 'Review research results',
      detail: 'Review recorded gaps before comparing.',
      route: '/intelligence/business-agent',
      entity_id: id,
      human_controlled: true,
    },
    counts: {},
    context: {
      confirmed: false,
      values: { category: id === A ? 'Goal A' : 'Goal B', currency: 'INR' },
    },
    context_confirmation: { required: true, source: 'PROPOSED' },
    remaining_requirements: ['meaningful_product_evidence'],
    human_controlled: true,
  };
}
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
async function setup(id: string | null = A) {
  const params = new BehaviorSubject(convertToParamMap(id === null ? {} : { goal_id: id }));
  const api = {
    active: vi.fn().mockResolvedValue(journey(B)),
    get: vi.fn().mockResolvedValue(journey(id || A)),
    confirmContext: vi.fn().mockResolvedValue(journey(id || A)),
  };
  await TestBed.configureTestingModule({
    imports: [CommerceJourneyContextComponent],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { queryParamMap: params } },
      { provide: CommerceJourneyService, useValue: api },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(CommerceJourneyContextComponent);
  return { fixture, params, api, component: fixture.componentInstance };
}
describe('Selected-goal journey contract', () => {
  it('does not reinterpret opportunity IDs or missing IDs as Business Agent goal context', () => {
    expect(commerceGoalParams('/intelligence/sourcing-economics', A)).toBeNull();
    expect(commerceGoalParams('/intelligence/product-opportunities', A)).toBeNull();
    expect(commerceGoalParams('/intelligence/business-agent', null)).toBeNull();
    expect(commerceGoalParams('/intelligence/business-agent', A)).toEqual({ goal_id: A });
  });
  it('exposes loading without a previous-goal confirmation action', async () => {
    const { fixture, api } = await setup();
    const pending = deferred<CommerceJourney>();
    api.get.mockReturnValueOnce(pending.promise);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-loading-state')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Confirm goal context');
    pending.resolve(journey(A));
    await fixture.whenStable();
  });
  it('preserves visible confirmation feedback and prevents concurrent duplicate clicks', async () => {
    const { fixture, api, component } = await setup();
    fixture.detectChanges();
    await fixture.whenStable();
    const pending = deferred<CommerceJourney>();
    api.confirmContext.mockReturnValueOnce(pending.promise);
    const save = component.confirmContext();
    await component.confirmContext();
    expect(api.confirmContext).toHaveBeenCalledTimes(1);
    pending.resolve({
      ...journey(A),
      context_confirmation: { required: false, source: 'USER_CONFIRMED' },
    });
    await save;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain(
      'Goal context confirmed.',
    );
  });
  it('retains the goal after rejected confirmation and permits an explicit retry', async () => {
    const { fixture, api, component } = await setup();
    fixture.detectChanges();
    await fixture.whenStable();
    api.confirmContext.mockRejectedValueOnce({ status: 409 });
    await component.confirmContext();
    expect(component.journey()?.goal_id).toBe(A);
    expect(component.confirming()).toBe(false);
    expect(component.confirmationMessage()).toContain('could not be confirmed');
    await component.confirmContext();
    expect(api.confirmContext).toHaveBeenCalledTimes(2);
  });
  it('loads the explicit owner-scoped goal instead of a newer active goal', async () => {
    const { fixture, api, component } = await setup();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(api.get).toHaveBeenCalledWith(A);
    expect(api.active).not.toHaveBeenCalled();
    expect(component.journey()?.goal_id).toBe(A);
  });
  it('retains active journey behavior when no goal parameter is supplied', async () => {
    const { fixture, api, component } = await setup(null);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(api.active).toHaveBeenCalledOnce();
    expect(component.journey()?.goal_id).toBe(B);
  });
  for (const id of ['', 'not-a-uuid'])
    it(`fails closed for explicit invalid scope ${JSON.stringify(id)}`, async () => {
      const { fixture, api, component } = await setup(id);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(api.active).not.toHaveBeenCalled();
      expect(api.get).not.toHaveBeenCalled();
      expect(component.journey()).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('No different goal');
    });
  it('shows unavailable scope and retry without an active-goal fallback', async () => {
    const { fixture, api, component } = await setup();
    api.get.mockRejectedValue({ status: 404 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.journey()).toBeNull();
    expect(api.active).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('app-error-state')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Confirm goal context');
  });
  it('does not misrepresent a failed active read as an empty installation', async () => {
    const { fixture, api } = await setup(null);
    api.active.mockRejectedValue({ status: 500 });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-error-state')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Start a guided journey');
  });
  it('retains legitimate no-goal empty state after a successful active read', async () => {
    const { fixture, api } = await setup(null);
    api.active.mockResolvedValue(null);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Start a guided journey');
  });
  it('ignores a delayed old goal after switching scope', async () => {
    const { fixture, api, params, component } = await setup();
    const old = deferred<CommerceJourney>();
    api.get.mockReturnValueOnce(old.promise).mockResolvedValueOnce(journey(B));
    fixture.detectChanges();
    params.next(convertToParamMap({ goal_id: B }));
    await Promise.resolve();
    await Promise.resolve();
    old.resolve(journey(A));
    await fixture.whenStable();
    expect(component.journey()?.goal_id).toBe(B);
  });
  it('a confirmation targets displayed goal and cannot replace a newly selected goal', async () => {
    const { fixture, api, params, component } = await setup();
    fixture.detectChanges();
    await fixture.whenStable();
    const pending = deferred<CommerceJourney>();
    api.confirmContext.mockReturnValueOnce(pending.promise);
    const save = component.confirmContext();
    expect(api.confirmContext).toHaveBeenCalledWith(A, journey(A).context.values);
    api.get.mockResolvedValueOnce(journey(B));
    params.next(convertToParamMap({ goal_id: B }));
    await Promise.resolve();
    pending.resolve(journey(A));
    await save;
    await fixture.whenStable();
    expect(component.journey()?.goal_id).toBe(B);
    expect(component.confirmationMessage()).not.toBe('Goal context confirmed.');
  });
  it('retry reads the same explicit goal, never active', async () => {
    const { fixture, api, component } = await setup();
    api.get.mockRejectedValueOnce({ status: 503 }).mockResolvedValueOnce(journey(A));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-error-state button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(api.get).toHaveBeenLastCalledWith(A);
    expect(api.active).not.toHaveBeenCalled();
    expect(component.journey()?.goal_id).toBe(A);
  });
  it('rejects a response for another explicit goal', async () => {
    const { fixture, api, component } = await setup();
    api.get.mockResolvedValue(journey(B));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(component.journey()).toBeNull();
  });
  it('summary, next action and Goal/Research links all retain the same goal', async () => {
    const { fixture } = await setup();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const links = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>(
        'a[href^="/intelligence/business-agent"]',
      ),
    ];
    expect(links.length).toBe(4);
    for (const link of links) expect(new URL(link.href).searchParams.get('goal_id')).toBe(A);
  });
});
