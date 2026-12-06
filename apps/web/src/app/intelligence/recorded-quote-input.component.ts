import { Component, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { SavedQuoteComparison, savedQuoteComparison } from './saved-quote-comparison';

interface InputRow {
  id: string;
  context_id: string;
  supplier_quote_id: string | null;
  unit_price: string | number | null;
  currency: string | null;
  provenance: string;
  recorded_link_status?: { status: string; reason: string };
  metadata_json: Record<string, unknown>;
}
interface Detail {
  context: {
    id: string;
    version: number;
    product_id: string | null;
    product_opportunity_id?: string | null;
  };
  quotes: InputRow[];
  quote_history?: InputRow[];
}

@Component({
  selector: 'app-recorded-quote-input',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <section class="linked-input" aria-label="Recorded quote terms for Economics">
      <h3>Use exact recorded quote terms</h3>
      <p>
        Choose a saved comparison and one exact quote version. This records an economic input, not
        supplier selection, HUMAN commercial approval or permission to contact/purchase. Freight,
        tax and other costs remain separate.
      </p>
      <button type="button" (click)="load()" [disabled]="busy()">
        Load / refresh input linkage
      </button>
      @if (!detail()) {
        <p>Linkage has not been checked. Load recorded inputs before relying on current terms.</p>
      }
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
      @if (message()) {
        <p role="status">{{ message() }}</p>
      }
      @if (busy()) {
        <p role="status">Checking or recording exact input…</p>
      }
      <label
        >Saved comparison ID<input name="economic-comparison-id" [(ngModel)]="comparisonId"
      /></label>
      <button
        type="button"
        (click)="review()"
        [disabled]="busy() || !comparisonId.trim() || !detail()"
      >
        Review recorded source
      </button>
      @if (saved(); as source) {
        <p>
          Comparison {{ source.id }} — {{ source.freshness.status }}. Product
          {{ source.product_id }}. Price ordering is advisory only.
        </p>
        <label
          >Exact recorded quote version
          <select
            name="economic-source-quote"
            [(ngModel)]="quoteId"
            (ngModelChange)="confirmed = false"
          >
            <option value="">Choose explicitly — no cheapest/latest default</option>
            @for (
              row of source.payload.projection.recorded_price_comparison?.rows || [];
              track row.quote_id
            ) {
              <option [value]="row.quote_id" [disabled]="!row.eligible">
                {{ row.quote_id }} v{{ quoteVersion(row.quote_id) }} —
                {{ row.eligible ? 'Recorded basis available' : 'Incomplete / incompatible' }}
              </option>
            }
          </select>
        </label>
        <details>
          <summary>Inspect frozen original terms and evidence</summary>
          <pre tabindex="0" role="region" aria-label="Recorded source evidence">{{
            source.payload | json
          }}</pre>
        </details>
        <label
          >Existing input to replace (explicit refresh)
          <select
            name="economic-replace-input"
            [(ngModel)]="replaceId"
            (ngModelChange)="confirmed = false"
          >
            <option value="">None — only for an empty price basis</option>
            @for (row of detail()?.quotes || []; track row.id) {
              <option [value]="row.id">
                {{ row.id }} — {{ row.unit_price ?? 'UNKNOWN' }} {{ row.currency || '' }}
              </option>
            }
          </select>
        </label>
        <p>
          No prior input is overwritten. Ambiguous multiple prices or a PRODUCT_COST component must
          be reviewed separately.
        </p>
        <label
          >Seller unit-price override (optional)<input
            name="economic-price-override"
            inputmode="decimal"
            [(ngModel)]="overridePrice"
            (ngModelChange)="confirmed = false"
        /></label>
        <label
          >Override reason (required when overriding)<input
            name="economic-override-reason"
            [(ngModel)]="overrideReason"
            (ngModelChange)="confirmed = false"
        /></label>
        <label
          ><input type="checkbox" name="confirm-recorded-input" [(ngModel)]="confirmed" /> I choose
          this exact quote/version as this context's input; this is not commercial approval.</label
        >
        <button
          type="button"
          (click)="save()"
          [disabled]="busy() || !confirmed || !quoteId || source.freshness.status !== 'CURRENT'"
        >
          Record linked economic input
        </button>
        @if (source.freshness.status !== 'CURRENT') {
          <p>
            Recompute and save a new comparison in Sourcing before importing. The old evidence
            remains history.
          </p>
        }
      }
      @for (row of detail()?.quote_history || detail()?.quotes || []; track row.id) {
        <article>
          <h4>Input {{ row.id }} — {{ active(row.id) ? 'Active' : 'Replaced / history only' }}</h4>
          <p>
            {{ row.unit_price ?? 'UNKNOWN' }} {{ row.currency || 'UNKNOWN' }} — {{ row.provenance }}
          </p>
          <p>
            {{ row.recorded_link_status?.status || 'UNKNOWN' }}:
            {{
              row.recorded_link_status?.reason ||
                'Lineage not reported. Refresh the API and review the source.'
            }}
          </p>
          <details>
            <summary>Original lineage and seller override for {{ row.id }}</summary>
            <pre tabindex="0" role="region" [attr.aria-label]="'Input lineage ' + row.id">{{
              row.metadata_json | json
            }}</pre>
          </details>
        </article>
      }
      <a
        routerLink="/intelligence/sourcing"
        [queryParams]="{ opportunity_id: detail()?.context?.product_opportunity_id }"
        >Review and recompute saved comparisons in Sourcing</a
      >
    </section>
  `,
  styles: [
    `
      .linked-input {
        border: 1px solid #9bb9bd;
        padding: 1rem;
        margin-block: 1rem;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      label {
        display: grid;
        gap: 0.4rem;
        margin-block: 0.8rem;
      }
      input,
      select,
      button {
        font: inherit;
        max-width: 100%;
        min-height: 44px;
        box-sizing: border-box;
      }
      input,
      select {
        width: 100%;
        min-width: 0;
      }
      input[type='checkbox'] {
        width: auto;
        justify-self: start;
      }
      pre {
        max-width: 100%;
        max-height: 24rem;
        overflow: auto;
        background: #fff;
        color: #122b33;
        padding: 0.6rem;
      }
      article {
        border-top: 1px solid #9bb9bd;
        margin-top: 1rem;
      }
      button {
        margin: 0.3rem 0;
      }
    `,
  ],
})
export class RecordedQuoteInputComponent {
  readonly contextId = input.required<string>();
  readonly changed = output<void>();
  private readonly http = inject(HttpClient);
  readonly detail = signal<Detail | null>(null);
  readonly saved = signal<SavedQuoteComparison | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  comparisonId = '';
  quoteId = '';
  replaceId = '';
  overridePrice = '';
  overrideReason = '';
  confirmed = false;
  private epoch = 0;
  private requestMaterial = '';
  private requestKey = '';
  constructor() {
    effect(() => {
      this.contextId();
      this.epoch++;
      this.detail.set(null);
      this.saved.set(null);
      this.busy.set(false);
      this.error.set('');
      this.message.set('');
      this.comparisonId = '';
      this.quoteId = '';
      this.replaceId = '';
      this.overridePrice = '';
      this.overrideReason = '';
      this.confirmed = false;
    });
  }
  active(id: string): boolean {
    return !!this.detail()?.quotes.some((x) => x.id === id);
  }
  quoteVersion(id: string): number | null {
    return this.saved()?.payload.projection.rows.find((r) => r.quote_id === id)?.version ?? null;
  }
  async load(): Promise<void> {
    const epoch = this.epoch,
      id = this.contextId();
    this.busy.set(true);
    this.error.set('');
    try {
      const r = await firstValueFrom(
        this.http.get<Detail>(
          `${environment.apiUrl}/intelligence/sourcing-economics/contexts/${id}`,
        ),
      );
      if (epoch !== this.epoch) return;
      if (r.context.id !== id || !Number.isInteger(r.context.version)) throw Error('SCOPE');
      this.detail.set(r);
    } catch {
      if (epoch === this.epoch)
        this.error.set(
          'Input linkage is unavailable. Reload the exact economic context; no other product or supplier was substituted.',
        );
    } finally {
      if (epoch === this.epoch) this.busy.set(false);
    }
  }
  async review(): Promise<void> {
    if (this.busy() || !this.detail()) return;
    const epoch = this.epoch;
    this.busy.set(true);
    this.error.set('');
    this.saved.set(null);
    this.quoteId = '';
    this.confirmed = false;
    this.overridePrice = '';
    this.overrideReason = '';
    try {
      const raw = await firstValueFrom(
        this.http.get<unknown>(
          `${environment.apiUrl}/intelligence/sourcing/comparison-snapshots/${this.comparisonId.trim()}`,
        ),
      );
      if (epoch !== this.epoch) return;
      const row = savedQuoteComparison(raw, this.detail()!.context.product_id || '', '');
      if (!row) throw Error('SCOPE');
      this.saved.set(row);
    } catch {
      if (epoch === this.epoch)
        this.error.set(
          'That saved comparison is missing, inaccessible or belongs to another Product. Review the exact ID and required installation migration; no alternative was selected.',
        );
    } finally {
      if (epoch === this.epoch) this.busy.set(false);
    }
  }
  async save(): Promise<void> {
    const source = this.saved(),
      detail = this.detail(),
      quote = source?.payload.projection.recorded_price_comparison?.rows.find(
        (x) => x.quote_id === this.quoteId,
      );
    const version = this.quoteVersion(this.quoteId);
    if (
      this.busy() ||
      !source ||
      !detail ||
      !quote?.eligible ||
      !version ||
      !Number.isInteger(version) ||
      !this.confirmed ||
      source.freshness.status !== 'CURRENT'
    )
      return;
    const epoch = this.epoch;
    const body = {
      context_id: this.contextId(),
      supplier_quote_id: quote.quote_id,
      recorded_source: {
        comparison_id: source.id,
        quote_version: version,
        expected_context_version: detail.context.version,
        confirmed: true,
        supersedes_input_id: this.replaceId || null,
        ...(this.overridePrice.trim()
          ? {
              unit_price_override: this.overridePrice.trim(),
              override_reason: this.overrideReason.trim(),
            }
          : {}),
      },
    };
    const material = JSON.stringify(body);
    if (material !== this.requestMaterial) {
      this.requestMaterial = material;
      this.requestKey = `linked-quote-${crypto.randomUUID()}`;
    }
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      const response = await firstValueFrom(
        this.http.post<{ quote: InputRow }>(
          `${environment.apiUrl}/intelligence/sourcing-economics/quotes`,
          { ...body, idempotency_key: this.requestKey },
        ),
      );
      if (epoch !== this.epoch) return;
      if (
        response.quote.context_id !== body.context_id ||
        response.quote.supplier_quote_id !== quote.quote_id
      )
        throw Error('SCOPE');
      await this.load();
      if (epoch !== this.epoch) return;
      this.confirmed = false;
      this.message.set(
        'Linked input saved. History retained; freeze a new input snapshot before calculating. No commercial approval was performed.',
      );
      this.changed.emit();
    } catch (e) {
      if (epoch === this.epoch)
        this.error.set(
          e instanceof HttpErrorResponse && [404, 409, 422].includes(e.status)
            ? 'Input was not confirmed saved: source/context/selection changed, required basis is missing, or an override needs a reason. Refresh input linkage, review exact source and replacement, then explicitly prepare a new action.'
            : 'Save was not confirmed. Retry the same action for safe idempotent recovery; no approval was performed.',
        );
    } finally {
      if (epoch === this.epoch) this.busy.set(false);
    }
  }
}
