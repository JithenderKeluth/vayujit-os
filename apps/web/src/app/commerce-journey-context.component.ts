import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Input,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';
import { ErrorStateComponent, LoadingStateComponent } from './shared/state-components';
import { CommerceJourneyService } from './commerce-journey.service';
import { CommerceJourneyStepperComponent } from './commerce-journey-stepper.component';
import { CommerceJourneySummaryComponent } from './commerce-journey-summary.component';
import { CommerceNextActionComponent } from './commerce-next-action.component';
import type { CommerceJourney } from './commerce-journey.types';
import { journeyResearchContextCopy } from './shared/research-trust-presentation';

@Component({
  selector: 'app-commerce-journey-context',
  standalone: true,
  imports: [
    RouterLink,
    ErrorStateComponent,
    LoadingStateComponent,
    CommerceJourneyStepperComponent,
    CommerceJourneySummaryComponent,
    CommerceNextActionComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section class="commerce-journey-context" aria-label="Guided commerce context">
    @if (loading()) {
      <app-loading-state message="Loading journey guidance…" />
    } @else if (loadError()) {
      <app-error-state
        title="Journey guidance is unavailable"
        [message]="loadError()"
        retryLabel="Retry journey guidance"
        (retry)="load()"
      >
        <a routerLink="/intelligence/research">Choose a saved research goal</a>
      </app-error-state>
    } @else if (journey(); as value) {
      <app-commerce-journey-summary [journey]="value" />
    } @else if (showEmptyState) {
      <app-commerce-journey-summary [journey]="null" />
    }
    @if (journey(); as value) {
      <p class="journey-trust" role="note">{{ trustLabel(value.trust) }}</p>
      <app-commerce-journey-stepper [stages]="value.stages" /><app-commerce-next-action
        [action]="value.next_action"
      />
      @if (value.commercial_readiness; as readiness) {
        <details class="journey-readiness" open>
          <summary>Commercial evidence readiness: {{ readiness.readiness.overall }}</summary>
          <p>
            Known {{ readiness.known_inputs.length }} · claimed {{ readiness.claims.length }} ·
            assumed {{ readiness.assumptions.length }} · unknown
            {{ readiness.unknown_inputs.length }}
          </p>
          @if (readiness.missing_inputs.length) {
            <p>
              <strong>Missing for calculation:</strong>
              {{ readiness.missing_inputs.length }} required input group(s).
            </p>
          }
          @if (readiness.readiness.safe_next_action; as action) {
            <p>{{ action }}</p>
          }
          <a href="/intelligence/sourcing-economics">Review commercial evidence</a>
        </details>
      }
      @if (value.context_confirmation.required) {
        <p class="journey-context-note">
          Confirm the proposed goal context in Business Agent before relying on it for consequential
          decisions.
        </p>
        <button
          type="button"
          class="op-button"
          (click)="confirmContext()"
          [disabled]="confirming()"
        >
          {{ confirming() ? 'Confirming…' : 'Confirm goal context' }}
        </button>
      }
      @if (confirmationMessage()) {
        <p role="status">{{ confirmationMessage() }}</p>
      }
    }
  </section>`,
  styles: [
    `
      .journey-readiness {
        margin: 0.75rem 0;
        padding: 0.8rem;
        border: 1px solid #bfd8dc;
        border-radius: 0.5rem;
        background: #f2f9fa;
      }
      .journey-trust {
        margin: 0.5rem 0;
        padding: 0.65rem 0.8rem;
        border-left: 3px solid #d49300;
        background: #fff8df;
      }
    `,
  ],
})
export class CommerceJourneyContextComponent implements OnInit {
  @Input() showEmptyState = true;
  private readonly service = inject(CommerceJourneyService, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private goalId: string | null = null;
  private requestVersion = 0;
  readonly journey = signal<CommerceJourney | null>(null);
  readonly loading = signal(false);
  readonly loadError = signal('');
  readonly confirming = signal(false);
  readonly confirmationMessage = signal('');

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => this.requestVersion++);
    if (!this.service) return;
    if (this.route) {
      this.route.queryParamMap
        .pipe(
          map((params) => params.get('goal_id')),
          distinctUntilChanged(),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((id) => {
          this.goalId = id;
          void this.load();
        });
    } else {
      void this.load();
    }
  }

  async load(): Promise<void> {
    if (!this.service) return;
    const version = ++this.requestVersion;
    const goalId = this.goalId;
    this.journey.set(null);
    this.loadError.set('');
    this.confirming.set(false);
    this.confirmationMessage.set('');
    this.loading.set(true);
    try {
      if (
        goalId !== null &&
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(goalId)
      ) {
        throw new Error('INVALID_GOAL_REFERENCE');
      }
      const value = goalId === null ? await this.service.active() : await this.service.get(goalId);
      if (goalId !== null && (!value || value.goal_id !== goalId || value.id !== goalId)) {
        throw new Error('GOAL_REFERENCE_MISMATCH');
      }
      if (version === this.requestVersion) this.journey.set(value);
    } catch {
      if (version === this.requestVersion)
        this.loadError.set(
          goalId === null
            ? 'Journey guidance could not be loaded. Retry or choose a saved research goal.'
            : 'This goal reference is invalid, unavailable, or could not be loaded. No different goal has been substituted. Retry or choose a saved research goal.',
        );
    } finally {
      if (version === this.requestVersion) this.loading.set(false);
    }
  }

  trustLabel(trust: CommerceJourney['trust']): string {
    return journeyResearchContextCopy(trust);
  }

  async confirmContext(): Promise<void> {
    const current = this.journey();
    if (!this.service || !current || this.confirming()) return;
    const version = this.requestVersion;
    this.confirming.set(true);
    this.confirmationMessage.set('');
    try {
      const value = await this.service.confirmContext(current.id, current.context.values);
      if (version !== this.requestVersion) return;
      if (value.id !== current.id || value.goal_id !== current.goal_id)
        throw new Error('GOAL_REFERENCE_MISMATCH');
      this.journey.set(value);
      this.confirmationMessage.set('Goal context confirmed.');
    } catch {
      if (version === this.requestVersion)
        this.confirmationMessage.set(
          'Context could not be confirmed. Review the goal in Business Agent.',
        );
    } finally {
      if (version === this.requestVersion) this.confirming.set(false);
    }
  }
}
