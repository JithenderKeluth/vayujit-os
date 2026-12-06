import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { JsonPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { BreadcrumbsComponent } from '../shared/breadcrumbs.component';
import { PageHeaderComponent } from '../shared/page-header.component';
import { CommerceJourneyContextComponent } from '../commerce-journey-context.component';
import {
  BlockedStateComponent,
  ErrorStateComponent,
  LoadingStateComponent,
} from '../shared/state-components';
import type { BreadcrumbItem } from '../shared/ux-foundation.types';
import { IntelligenceService } from './intelligence.service';
import { SupplierJourneyNavComponent } from './supplier-journey-nav.component';
import { ProductOpportunityService } from './product-opportunity.service';
import { CrossMarketplaceService } from './cross-marketplace.service';
import { legacyQuoteComparison, type LegacyQuoteComparison } from './legacy-quote-comparison';
import { savedQuoteComparison, type SavedQuoteComparison } from './saved-quote-comparison';

@Component({
  selector: 'app-sourcing-workspace',
  imports: [
    BlockedStateComponent,
    PageHeaderComponent,
    BreadcrumbsComponent,
    CommerceJourneyContextComponent,
    ErrorStateComponent,
    FormsModule,
    JsonPipe,
    LoadingStateComponent,
    RouterLink,
    SupplierJourneyNavComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sourcing-page" aria-labelledby="sourcing-title">
      <app-breadcrumbs [items]="breadcrumbs" />

      <app-page-header
        headingId="sourcing-title"
        eyebrow="Intelligence / Sourcing workspace"
        title="Requirements and supplier quotes"
        description="Prepare local requirements and record supplier terms for the selected product. Evidence review, HUMAN shortlisting and due diligence remain separate; supplier contact, purchasing and payments stay disabled."
      >
        <a page-header-actions routerLink="/intelligence">Back to Intelligence</a>
      </app-page-header>
      <app-supplier-journey-nav current="scenarios" />
      <app-commerce-journey-context />
      <p class="boundary-note">
        Local preparation only. Record terms you actually received; leave unknown price, MOQ,
        freight and tax blank. A saved quote is seller-entered evidence, not verified supplier terms
        or approval to purchase.
      </p>
      @if (scopeError()) {
        <app-blocked-state title="Sourcing context needs attention" [reason]="scopeError()" />
        @if (selectedContext(); as context) {
          <a [routerLink]="['/intelligence/product-opportunities', context.id]"
            >Return to this product and prepare its Catalog draft</a
          >
        }
      }
      @if (selectedContext(); as context) {
        <section class="context-banner" aria-label="Selected product context">
          <strong>Selected product:</strong> {{ context.name || context.product }} ·
          {{ context.category || 'Category not recorded'
          }}<span
            >Context carried from Product Research; confirm before creating a sourcing
            requirement.</span
          >
        </section>
      }
      @if (selectedContext(); as context) {
        <section class="context-summary" aria-label="Sourcing context facts">
          <span class="status-pill">PRODUCT CONTEXT</span>
          <strong>{{ context.name || context.product || 'Selected product' }}</strong>
          <div class="context-facts">
            <span>{{ context.category || 'Category unknown' }}</span>
            <span>{{ context.marketplace || 'Marketplace unknown' }}</span>
            <span>{{ context.market || 'Market unknown' }}</span>
            <span>{{ context.currency || 'Currency unknown' }}</span>
            <span>{{ supplierOptions().length }} product-related supplier record(s)</span>
            <span>{{ context.verification }}</span>
          </div>
          <small
            >No UUID re-entry is needed; context is carried from Product Research and Supplier
            Intelligence.</small
          >
        </section>
      } @else {
        <section class="blocked-banner" aria-label="Sourcing prerequisite">
          <app-blocked-state
            title="Select a product before starting sourcing"
            reason="Open Product Opportunities and choose the product to evaluate before creating a sourcing requirement."
          />
          <a routerLink="/intelligence/product-opportunities">Open Product Opportunities</a>
        </section>
      }
      @if (error()) {
        <app-error-state title="Sourcing data is unavailable" [message]="error()" />
      }
      @if (busy()) {
        <app-loading-state message="Updating sourcing workspace..." />
      }
      <section class="readiness panel" aria-labelledby="readiness-title">
        <div>
          <p class="eyebrow">SOURCING OVERVIEW</p>
          <h2 id="readiness-title">Know what is ready before you spend</h2>
          <p>
            Each stage stays explicit about evidence, assumptions, missing inputs, and human
            approval.
          </p>
        </div>
        <div class="readiness-grid">
          <article>
            <span>Requirement</span
            ><strong>{{ requirements().length ? 'READY' : 'NEEDS SETUP' }}</strong
            ><small>{{
              requirements().length
                ? 'Current requirement available'
                : 'Confirm product and quantity'
            }}</small>
          </article>
          <article>
            <span>Suppliers</span
            ><strong>{{
              supplierOptions().length ? 'AVAILABLE FOR REVIEW' : 'NEEDS REVIEW'
            }}</strong
            ><small>{{ supplierOptions().length }} supplier(s) carried from research</small>
          </article>
          <article>
            <span>Quotes</span><strong>{{ quotes().length ? 'RECORDED' : 'NOT RECORDED' }}</strong
            ><small>{{
              quotes().length ? 'Review provenance before use' : 'No supplier pricing yet'
            }}</small>
          </article>
          <article>
            <span>Economics</span><strong>{{ lastScenario() ? 'MODELED' : 'NOT READY' }}</strong
            ><small>{{
              lastScenario()
                ? 'Known inputs only'
                : 'Requires quote, freight, and selling-price inputs'
            }}</small>
          </article>
        </div>
        <div class="next-action">
          <span class="status-pill">NEXT BEST ACTION</span
          ><strong>{{
            requirements().length
              ? quotes().length
                ? lastScenario()
                  ? 'Review the Decision Brief'
                  : 'Complete landed-cost inputs'
                : 'Collect or record a supplier quote'
              : 'Confirm the sourcing requirement'
          }}</strong
          ><span>{{
            requirements().length
              ? quotes().length
                ? lastScenario()
                  ? 'Compare scenarios and record an explicit human decision.'
                  : 'Unknown freight, FX, duty, and tax stay visible until evidenced.'
                : 'RFQ preparation is local; sending remains a human-controlled action.'
              : 'Start with quantity, market, and supplier constraints.'
          }}</span>
        </div>
      </section>
      <section class="metric-grid" aria-label="Sourcing overview">
        <article>
          <span>Active requirements</span
          ><strong>{{ overview()?.['active_requirements'] ?? 0 }}</strong>
        </article>
        <article>
          <span>Open RFQs</span><strong>{{ overview()?.['open_rfqs'] ?? 0 }}</strong>
        </article>
        <article>
          <span>Awaiting quotes</span><strong>{{ overview()?.['awaiting_quotes'] ?? 0 }}</strong>
        </article>
        <article>
          <span>Samples</span><strong>{{ overview()?.['samples'] ?? 0 }}</strong>
        </article>
        <article>
          <span>Inspections</span><strong>{{ overview()?.['inspections'] ?? 0 }}</strong>
        </article>
        <article>
          <span>Decisions awaiting review</span
          ><strong>{{ overview()?.['decisions_awaiting_review'] ?? 0 }}</strong>
        </article>
      </section>
      <nav class="tabs" aria-label="Sourcing sections">
        <a href="#requirements" (click)="activateSection($event, 'requirements')">Requirements</a>
        <a href="#rfqs" (click)="activateSection($event, 'rfqs')">RFQs</a>
        <a href="#quotes" (click)="activateSection($event, 'quotes')">Quotes</a>
        <a href="#samples" (click)="activateSection($event, 'samples')">Samples &amp; inspection</a>
        <a href="#comparison" (click)="activateSection($event, 'comparison')">Comparison</a>
        <a href="#negotiation" (click)="activateSection($event, 'negotiation')">Negotiation</a>
        <a href="#economics" (click)="activateSection($event, 'economics')"
          >Landed cost &amp; economics</a
        >
        <a href="#sensitivity" (click)="activateSection($event, 'sensitivity')">Sensitivity</a>
        <a href="#capital" (click)="activateSection($event, 'capital')">Capital &amp; cash</a>
        <a href="#critic" (click)="activateSection($event, 'critic')">Critic</a>
        <a href="#concentration" (click)="activateSection($event, 'concentration')"
          >Concentration</a
        >
        <a href="#decisions" (click)="activateSection($event, 'decisions')">Decisions</a>
      </nav>
      <section id="requirements" class="panel">
        <h2>Confirm the sourcing requirement</h2>
        <p>
          Confirm the business constraints suppliers should price. Product context is carried from
          the selected opportunity.
        </p>
        <form (submit)="$event.preventDefault(); createRequirement()" class="form-grid">
          <label
            >Category <input name="category" required [(ngModel)]="requirement.payload.category"
          /></label>
          <label
            >Target quantity <small class="field-help">Required starting quantity</small>
            <input
              name="quantity"
              type="number"
              min="1"
              [(ngModel)]="requirement.payload.target_quantity"
          /></label>
          <label
            >Requested quantity unit
            <select name="target-unit" [(ngModel)]="requirement.payload.target_unit">
              <option value="">UNKNOWN — select explicitly</option>
              <option value="PIECE">Piece</option>
              <option value="KG">Kilogram</option>
              <option value="LITRE">Litre</option>
              <option value="METRE">Metre</option>
            </select>
          </label>
          <label
            >Target market <input name="market" [(ngModel)]="requirement.payload.target_market"
          /></label>
          <label
            >Maximum MOQ <small class="field-help">Leave blank if unknown</small>
            <input name="moq" type="number" min="1" [(ngModel)]="requirement.payload.maximum_moq"
          /></label>
          <button
            type="submit"
            [disabled]="busy() || !selectedContext() || !requirement.product_id || !!scopeError()"
          >
            Confirm requirement
          </button>
        </form>
        <details class="advanced-panel">
          <summary>Advanced requirement identifiers</summary>
          <p class="hint">
            Technical identifiers are retained for audit; they are not needed for the normal
            journey.
          </p>
          <dl class="technical-list">
            <div>
              <dt>Product ID</dt>
              <dd>{{ requirement.product_id || 'AUTO-RESOLVED / UNKNOWN' }}</dd>
            </div>
            <div>
              <dt>Opportunity ID</dt>
              <dd>{{ requirement.opportunity_id || 'AUTO-RESOLVED / UNKNOWN' }}</dd>
            </div>
          </dl>
        </details>
        <ul>
          @for (row of requirements(); track row['id']) {
            <li>Requirement version {{ row['current_version'] }} - {{ row['status'] }}</li>
          }
        </ul>
      </section>
      <section id="rfqs" class="panel">
        <h2>Prepare a supplier pricing request</h2>
        <p>
          Prepare an RFQ for human review. Preparing it never sends a message or contacts a
          supplier.
        </p>
        @if (savedRFQs().length) {
          <label
            >Saved local pricing draft
            <select name="saved-rfq" [ngModel]="rfqId()" (ngModelChange)="selectRFQ($event)">
              <option value="">Choose a saved draft explicitly</option>
              @for (row of savedRFQs(); track row['id']) {
                <option [value]="row['id']">
                  {{ row['title'] }} · v{{ row['version'] }} · {{ row['dispatch_status'] }}
                </option>
              }
            </select>
          </label>
        }
        @if (!requirements().length || !supplierOptions().length) {
          <app-blocked-state
            title="Prepare an RFQ after the requirement and shortlist are ready"
            [reason]="
              !requirements().length
                ? 'Confirm the sourcing requirement first.'
                : 'Review and choose product-related supplier records before preparing a local draft.'
            "
          />
          <a routerLink="/intelligence/cross-marketplace">Review Supplier Intelligence</a>
        } @else {
          <form (submit)="$event.preventDefault(); createRFQ()" class="form-grid">
            <label>RFQ title <input name="rfq-title" required [(ngModel)]="rfq.title" /></label>
            <fieldset class="supplier-picker">
              <legend>Suppliers to request pricing from</legend>
              @for (supplier of supplierOptions(); track supplier.id) {
                <label class="check"
                  ><input
                    type="checkbox"
                    [checked]="rfq.supplier_ids_text.includes(supplier.id)"
                    (change)="toggleSupplier(supplier.id)"
                  />
                  {{ supplier.name }}</label
                >
              }
            </fieldset>
            <button type="submit" [disabled]="busy() || !rfq.supplier_ids_text">
              Prepare RFQ for review
            </button>
          </form>
          <div class="boundary-note">
            <strong>Prepared locally</strong
            ><span
              >Dispatch, email, marketplace messaging, and supplier contact remain disabled.</span
            >
          </div>
        }
        <details class="advanced-panel">
          <summary>Advanced RFQ controls</summary>
          <label
            >Requirement ID
            <input
              name="rfq-requirement"
              [(ngModel)]="rfq.requirement_id"
              placeholder="Auto-resolved from current requirement"
          /></label>
          <label
            >Supplier IDs
            <input
              name="rfq-suppliers"
              [(ngModel)]="rfq.supplier_ids_text"
              placeholder="Auto-resolved from shortlist"
          /></label>
        </details>
      </section>
      <section id="quotes" class="panel">
        <h2>Record supplier quotes</h2>
        <p>
          Quotes are supplier-provided or manually entered evidence. Currency is shown as supplied;
          no silent conversion occurs.
        </p>
        <p>
          First save a local pricing draft and select its exact supplier identity. Recording a quote
          never sends that draft. Quotes are not automatically imported into authoritative
          economics; review provenance and deliberately record the applicable cost basis there.
        </p>
        <form (submit)="$event.preventDefault(); createQuote()" class="form-grid">
          <label
            >Supplier
            <select name="quote-supplier" [(ngModel)]="quote.supplier_id">
              <option value="">Select product-related supplier record</option>
              @for (supplier of supplierOptions(); track supplier.id) {
                <option [value]="supplier.id">{{ supplier.name }}</option>
              }
            </select></label
          ><label
            >Quote reference
            <input
              name="quote-reference"
              required
              [(ngModel)]="quote.quote_reference"
              placeholder="Supplier reference or note" /></label
          ><label
            >Currency
            <input
              name="quote-currency"
              required
              maxlength="3"
              [(ngModel)]="quote.currency" /></label
          ><label
            >Quoted unit price
            <small class="field-help">Required; leave unknown values blank</small>
            <input
              name="quote-price"
              required
              type="text"
              inputmode="decimal"
              pattern="[0-9]+([.][0-9]{1,4})?"
              [(ngModel)]="quote.unit_price" /></label
          ><label
            >MOQ
            <small class="field-help">Unknown until supplied by the seller</small>
            <input name="quote-moq" required type="number" min="1" [(ngModel)]="quote.moq" /></label
          ><label
            >Quote valid until (optional ISO timestamp; include Z or a timezone offset)
            <input
              name="quote-valid-until"
              [(ngModel)]="quoteValidUntil"
              placeholder="Leave blank if unknown"
            />
          </label>
          <label
            ><input name="explicit-terms" type="checkbox" [(ngModel)]="explicitTerms" /> Record
            explicit commercial terms (optional; seller-entered, unverified)</label
          >
          @if (explicitTerms) {
            <fieldset class="form-grid">
              <legend>Recorded merchandise price basis — not landed cost</legend>
              <p>
                Use the original supplier quote. Only identical units with pack size 1 and matching
                currencies/delivery terms can be ordered by price. No pack conversion or FX occurs.
              </p>
              <label
                >Quoted unit
                <select name="terms-unit" [(ngModel)]="commercialTerms.unit">
                  <option value="">UNKNOWN</option>
                  <option value="PIECE">Piece</option>
                  <option value="KG">Kilogram</option>
                  <option value="LITRE">Litre</option>
                  <option value="METRE">Metre</option>
                  <option value="PACK">Pack (conversion unsupported)</option>
                </select></label
              >
              <label
                >Quoted pack / identity size (1 for a single declared unit)
                <input
                  name="terms-pack"
                  type="number"
                  min="1"
                  step="1"
                  [(ngModel)]="commercialTerms.pack_size"
              /></label>
              <label
                >Pricing
                <select name="terms-pricing" [(ngModel)]="commercialTerms.pricing">
                  <option value="FLAT">Flat recorded price</option>
                  <option value="TIERS">Inclusive quantity tiers</option>
                </select></label
              >
              @if (commercialTerms.pricing === 'TIERS') {
                <p>
                  Enter thresholds in increasing order, in the quoted unit. The greatest threshold
                  at or below the requested quantity applies; below the first tier is ineligible.
                </p>
                @for (tier of quoteTiers; track $index) {
                  <label
                    >Tier {{ $index + 1 }} minimum quantity
                    <input
                      [name]="'tier-quantity-' + $index"
                      [attr.name]="'tier-quantity-' + $index"
                      type="number"
                      min="1"
                      step="1"
                      [(ngModel)]="tier.quantity"
                      required
                  /></label>
                  <label
                    >Tier {{ $index + 1 }} original price in {{ quote.currency }} per quoted unit
                    <input
                      [name]="'tier-amount-' + $index"
                      [attr.name]="'tier-amount-' + $index"
                      type="text"
                      inputmode="decimal"
                      pattern="[0-9]+([.][0-9]{1,4})?"
                      [(ngModel)]="tier.amount"
                      required
                  /></label>
                }
                <button
                  type="button"
                  (click)="quoteTiers.push({ quantity: null, amount: '' })"
                  [disabled]="quoteTiers.length >= 50"
                >
                  Add quantity tier
                </button>
                <button
                  type="button"
                  (click)="quoteTiers.pop()"
                  [disabled]="quoteTiers.length <= 1"
                >
                  Remove last tier
                </button>
              }
              <label
                >Freight in recorded price
                <select name="terms-freight" [(ngModel)]="commercialTerms.freight">
                  <option value="UNKNOWN">UNKNOWN</option>
                  <option value="INCLUDED">Included as quoted</option>
                  <option value="EXCLUDED">Excluded — not zero or free</option>
                </select></label
              >
              <label
                >Quoted incoterm
                <select name="terms-incoterm" [(ngModel)]="commercialTerms.incoterm">
                  <option value="">UNKNOWN</option>
                  @for (term of incoterms; track term) {
                    <option [value]="term">{{ term }}</option>
                  }
                </select></label
              >
              <label
                >Exact quoted delivery / pickup basis
                <input
                  name="terms-delivery"
                  maxlength="240"
                  [(ngModel)]="commercialTerms.delivery_basis"
                  placeholder="Location and scope as stated in the quote"
              /></label>
              <label
                >Lead time in days (UNKNOWN if blank)
                <input
                  name="terms-lead"
                  type="number"
                  min="0"
                  max="3650"
                  step="1"
                  [(ngModel)]="commercialTerms.lead_time_days"
              /></label>
              <label
                >Original quote / evidence reference
                <textarea
                  name="terms-source"
                  required
                  minlength="3"
                  maxlength="2000"
                  [(ngModel)]="commercialTerms.source_note"
                ></textarea>
              </label>
            </fieldset>
          }
          <button
            type="submit"
            [disabled]="busy() || !quote.supplier_id || !(quote.rfq_id || rfqId())"
          >
            Record supplier quote
          </button>
        </form>
        <button type="button" class="secondary-action" (click)="loadQuotes()">
          Refresh recorded quotes
        </button>
        <ul>
          @for (row of quotes(); track row['id']) {
            <li>
              {{ row['quote_reference'] }} • v{{ row['version'] }} • {{ row['currency'] }}
              {{ row['unit_price'] }}
              · {{ quoteValidity(row) }} · Seller-entered, unverified
            </li>
          }
        </ul>
        <details class="advanced-panel">
          <summary>Advanced quote identifiers and provenance</summary>
          <label
            >RFQ ID
            <input
              name="quote-rfq"
              [(ngModel)]="quote.rfq_id"
              placeholder="Auto-resolved from prepared RFQ"
          /></label>
          <p class="hint">
            Supplier quote, observed listing price, user assumption, and calculated values remain
            separate evidence types.
          </p>
        </details>
      </section>
      <section id="samples" class="panel">
        <h2>Validate samples and inspections</h2>
        <p>
          Use samples and inspections to reduce supplier risk before relying on commercial
          assumptions.
        </p>
        <form (submit)="$event.preventDefault(); createSample()" class="form-grid">
          <label
            >Supplier
            <select name="sample-supplier" [(ngModel)]="sample.supplier_id">
              <option value="">Select product-related supplier record</option>
              @for (supplier of supplierOptions(); track supplier.id) {
                <option [value]="supplier.id">{{ supplier.name }}</option>
              }
            </select></label
          ><label
            >Quantity
            <input
              name="sample-quantity"
              type="number"
              min="1"
              [(ngModel)]="sample.quantity" /></label
          ><button type="submit" [disabled]="busy() || !sample.supplier_id">
            Request sample locally
          </button>
        </form>
        <div class="boundary-note">
          <strong>Evidence step only</strong
          ><span
            >Sample status, cost, outcome, and evidence remain reviewable; no order or payment is
            created.</span
          >
        </div>
        <details class="advanced-panel">
          <summary>Advanced sample/RFQ identifiers</summary>
          <label>RFQ ID <input name="sample-rfq" [(ngModel)]="sample.rfq_id" /></label>
        </details>
      </section>
      <section id="economics" class="panel">
        <h2>Complete landed-cost inputs</h2>
        <p>
          Use the authoritative Sourcing Economics workspace for immutable snapshots, FX, freight,
          duty/tax, sensitivity, capital, and Decision Brief output. Unknown values stay unknown.
        </p>
        <div class="economics-handoff">
          <strong>{{
            lastScenario() ? 'Known-cost scenario available' : 'Landed cost is not complete yet'
          }}</strong
          ><span>{{
            lastScenario()
              ? 'Review the result below, then open the full Decision Brief.'
              : 'Missing freight, FX, duty/tax, or selling-price evidence must stay visible.'
          }}</span
          ><a routerLink="/intelligence/sourcing-economics" [queryParams]="economicsQuery()"
            >Open landed-cost economics</a
          >
        </div>
        <details class="advanced-panel">
          <summary>Advanced local scenario tool</summary>
          <p class="hint">
            This preserves the existing deterministic behavior and never recalculates authoritative
            economics in Angular.
          </p>
          <form (submit)="$event.preventDefault(); calculate()" class="form-grid">
            <label
              >Requirement ID
              <input name="cost-requirement" [(ngModel)]="scenario.requirement_id" /></label
            ><label
              >Supplier price
              <input
                name="cost-price"
                type="number"
                min="0"
                [(ngModel)]="scenario.inputs.unit_supplier_price" /></label
            ><label
              >Freight assumption
              <input
                name="cost-freight"
                type="number"
                min="0"
                [(ngModel)]="scenario.inputs.freight" /></label
            ><label
              >Selling price
              <input
                name="cost-selling"
                type="number"
                min="0"
                [(ngModel)]="scenario.inputs.selling_price" /></label
            ><label
              >Quantity
              <input
                name="cost-quantity"
                type="number"
                min="1"
                [(ngModel)]="scenario.inputs.quantity" /></label
            ><button type="submit" [disabled]="busy()">Calculate deterministic scenario</button>
          </form>
          @if (lastScenario()) {
            <pre aria-label="Cost result">{{ lastScenario() | json }}</pre>
          }
        </details>
      </section>
      <section id="comparison" class="panel evidence-panel">
        <h2>Quote comparison</h2>
        <p>
          Compare suppliers and scenarios on cost, MOQ, lead time, evidence completeness, risk, and
          important unknowns. The workspace never picks a winner automatically.
        </p>
        <p>
          A shared currency does not establish comparable quantity, tier, unit, pack, delivery or
          freight terms. Older quotes without those authoritative links remain UNKNOWN; no cheapest
          or best offer is designated here.
        </p>
        <button
          type="button"
          (click)="reviewComparability()"
          [disabled]="!rfqId() || comparisonLoading() || savedComparisonBusy() || !!scopeError()"
        >
          Review quote comparability
        </button>
        @if (!rfqId()) {
          <p>Select the exact saved local pricing draft above before reviewing its quotes.</p>
        }
        @if (comparisonLoading()) {
          <p role="status">Loading the selected pricing draft's comparison…</p>
        }
        @if (comparisonError()) {
          <p role="alert">{{ comparisonError() }}</p>
        }
        @if (comparison(); as result) {
          <section class="panel" aria-label="Quote comparability result">
            <h3>Legacy field-only gate: {{ result.status }}</h3>
            @if (result.recorded_price_comparison; as scoped) {
              <p>
                Explicit recorded-price assessment: {{ scoped.status }}. Legacy diagnostics below
                apply only to unstructured fields; the separate scoped calculation follows them.
                Neither result is supplier approval or landed-cost readiness.
              </p>
            }
            <p>
              Requested quantity: {{ result.requested_quantity.value ?? 'UNKNOWN' }} · Requirement
              version {{ result.requested_quantity.requirement_version }}
            </p>
            <ul>
              @for (reason of result.reasons; track $index) {
                <li>{{ reason }}</li>
              }
            </ul>
            @for (row of result.rows; track row.quote_id) {
              <article>
                <h4>{{ row.quote_reference }} · v{{ row.version }} · {{ row.eligibility }}</h4>
                <p>
                  {{ supplierLabel(row.supplier_id) }} · Original quoted price:
                  {{ row.original.unit_price ?? 'UNKNOWN' }}
                  {{ row.original.currency ?? 'UNKNOWN' }}
                </p>
                <ul>
                  @for (dimension of row.dimensions; track dimension.key) {
                    <li>
                      <strong>{{ dimension.label }} — {{ dimension.state }}:</strong>
                      {{ dimension.reason }}
                    </li>
                  }
                </ul>
                <details>
                  <summary>Original recorded quote and evidence (unverified)</summary>
                  <pre
                    tabindex="0"
                    role="region"
                    [attr.aria-label]="'Original record for ' + row.quote_reference"
                    >{{ row.original | json }}</pre
                  >
                </details>
              </article>
            }
            <p>
              Legacy gate above: No normalized price or conversion was calculated. Original terms
              and evidence remain in the quote records. A HUMAN choice does not establish
              equivalence or authorize a purchase.
            </p>
            @if (result.recorded_price_comparison; as recorded) {
              <section aria-label="Explicit recorded price normalization">
                <h3>Explicit recorded price basis: {{ recorded.status }}</h3>
                <p>
                  Separate from the legacy gate above. This is recorded merchandise price, not
                  landed cost, profitability or best supplier. Excluded freight remains unknown in
                  total economics.
                </p>
                <ul>
                  @for (reason of recorded.reasons; track $index) {
                    <li>{{ reason }}</li>
                  }
                </ul>
                @for (row of recorded.rows; track row.quote_id) {
                  <article>
                    <h4>Quote {{ row.quote_id }}</h4>
                    <ul>
                      @for (reason of row.reasons; track $index) {
                        <li>{{ reason }}</li>
                      }
                    </ul>
                    @if (row.normalized; as n) {
                      <p>
                        Identity-normalized recorded unit price: {{ n.unit_price }}
                        {{ n.currency }} / {{ n.quantity_unit }}. Requested quantity merchandise
                        total: {{ n.requested_quantity_total }} {{ n.currency }}.
                      </p>
                      <p>
                        Basis: {{ n.conversion_basis }}; factor {{ n.conversion_factor }}. Freight
                        {{ n.freight }}; {{ n.incoterm }}; {{ n.delivery_basis }}. Lead time
                        {{ n.lead_time_days }} days. Calculation {{ n.calculation_version }}.
                      </p>
                    }
                  </article>
                }
                @if (recorded.ranking_eligible) {
                  <h4>Recorded unit-price order (ties share a rank; advisory only)</h4>
                  <ol>
                    @for (rank of recorded.ranking; track rank.quote_id) {
                      <li>Price rank {{ rank.rank }} — quote {{ rank.quote_id }}</li>
                    }
                  </ol>
                }
                <p>{{ recorded.human_limit }}</p>
              </section>
            }
            <a routerLink="/intelligence/sourcing-economics" [queryParams]="economicsQuery()"
              >Review authoritative Economics inputs</a
            >
          </section>
        }
        <section aria-label="Saved comparison history">
          <h3>Save and reopen comparison evidence</h3>
          <p>
            Saving records the evaluated inputs and advisory result, including blocked or empty
            sets. It is not HUMAN selection, landed-cost readiness, provider authorization or
            publishing. Recompute creates a new record; it never replaces history.
          </p>
          <button type="button" (click)="saveCurrentComparison()" [disabled]="!canSaveComparison()">
            Save reviewed comparison
          </button>
          @if (!comparison()?.evaluation_fingerprint) {
            <p>
              Review the exact current pricing draft before saving. A missing API fingerprint cannot
              support a durable save.
            </p>
          }
          @if (recomputeParent()) {
            <p role="status">
              Fresh preview prepared for recomputation of {{ recomputeParent() }}. Review it, then
              explicitly save a new snapshot.
            </p>
          }
          <button
            type="button"
            (click)="loadComparisonHistory()"
            [disabled]="!rfqId() || savedComparisonBusy()"
          >
            Load saved comparison history
          </button>
          <label
            >Saved comparison ID (or choose a listed version)<input
              name="saved-comparison-id"
              [(ngModel)]="savedComparisonId"
              maxlength="36"
          /></label>
          <button
            type="button"
            (click)="openSavedComparison(savedComparisonId)"
            [disabled]="!savedComparisonId.trim() || savedComparisonBusy()"
          >
            Open saved comparison
          </button>
          @if (savedComparisonBusy()) {
            <p role="status">Loading or saving comparison evidence…</p>
          }
          @if (savedComparisonError()) {
            <p role="alert">{{ savedComparisonError() }}</p>
          }
          <ul>
            @for (item of comparisonHistory(); track item.id) {
              <li>
                Version {{ item.version }} · {{ item.evaluated_at }}
                <button
                  type="button"
                  (click)="openSavedComparison(item.id)"
                  [disabled]="savedComparisonBusy()"
                >
                  Open saved version {{ item.version }}
                </button>
              </li>
            }
          </ul>
          @if (comparisonHistoryLoaded() && !comparisonHistory().length) {
            <p>No saved comparison exists for this exact pricing draft.</p>
          }
          @if (savedComparison(); as saved) {
            <section aria-label="Frozen saved comparison">
              <h3>Saved comparison v{{ saved.version }} — {{ saved.freshness.status }}</h3>
              <p>
                Freshness is checked when this snapshot is read, not continuously. Refresh it before
                relying on current dependencies.
              </p>
              <p>
                Snapshot {{ saved.id }}. Product {{ saved.product_id }}. Pricing draft
                {{ saved.rfq_id }} v{{ saved.payload.rfq.version }}. Evaluated
                {{ saved.evaluated_at }}. Original result remains frozen even when dependencies
                change.
              </p>
              <ul>
                @for (reason of saved.freshness.reasons; track $index) {
                  <li>{{ reason }}</li>
                }
              </ul>
              <button
                type="button"
                (click)="openSavedComparison(saved.id)"
                [disabled]="savedComparisonBusy()"
              >
                Refresh saved comparison freshness
              </button>
              <button
                type="button"
                (click)="recomputeSavedComparison()"
                [disabled]="
                  savedComparisonBusy() ||
                  !!scopeError() ||
                  saved.rfq_id !== rfqId() ||
                  saved.product_id !== requirement.product_id
                "
              >
                Recompute as a new comparison
              </button>
              <p>
                Requested quantity
                {{ saved.payload.projection.requested_quantity.value ?? 'UNKNOWN' }}
                {{
                  saved.payload.projection.recorded_price_comparison?.requested_unit ?? 'UNKNOWN'
                }}; pinned requirement v{{
                  saved.payload.projection.requested_quantity.requirement_version
                }}.
              </p>
              <p>Frozen legacy decision: {{ saved.payload.projection.status }}.</p>
              <ul>
                @for (reason of saved.payload.projection.reasons; track $index) {
                  <li>{{ reason }}</li>
                }
              </ul>
              <details>
                <summary>Frozen dependency lineage and source versions</summary>
                <p>
                  Original version snapshots and any missing legacy-version gaps are retained here,
                  without inventing replacement evidence.
                </p>
                <pre tabindex="0" role="region" aria-label="Frozen comparison dependency lineage">{{
                  saved.payload | json
                }}</pre>
              </details>
              @for (row of saved.payload.projection.rows; track row.quote_id) {
                <details>
                  <summary>Frozen quote {{ row.quote_reference }} v{{ row.version }}</summary>
                  <p>
                    Quote {{ row.quote_id }}; original {{ row.original.unit_price ?? 'UNKNOWN' }}
                    {{ row.original.currency ?? 'UNKNOWN' }}.
                  </p>
                  <pre
                    tabindex="0"
                    role="region"
                    [attr.aria-label]="'Frozen original evidence for ' + row.quote_reference"
                    >{{ row.original | json }}</pre
                  >
                </details>
              }
              @if (saved.payload.projection.recorded_price_comparison; as result) {
                <p>
                  Frozen recorded-price decision: {{ result.status }}. Calculation
                  {{ result.version }}. Unsupported FX/pack conversions remain blocked.
                </p>
                <ul>
                  @for (reason of result.reasons; track $index) {
                    <li>{{ reason }}</li>
                  }
                </ul>
                @for (row of result.rows; track row.quote_id) {
                  <p>
                    Quote {{ row.quote_id }}:
                    @if (row.normalized; as n) {
                      {{ n.unit_price }} {{ n.currency }} / {{ n.quantity_unit }}; total
                      {{ n.requested_quantity_total }}; {{ n.conversion_basis }} factor
                      {{ n.conversion_factor }}.
                    }
                  </p>
                  <ul>
                    @for (reason of row.reasons; track $index) {
                      <li>{{ reason }}</li>
                    }
                  </ul>
                }
                <ol>
                  @for (rank of result.ranking; track rank.quote_id) {
                    <li>Saved advisory price rank {{ rank.rank }} — {{ rank.quote_id }}</li>
                  }
                </ol>
                <p>{{ result.human_limit }}</p>
              }
            </section>
          }
        </section>
        <div class="comparison-callout">
          <strong>{{
            quotes().length
              ? quotes().length + ' quote(s) available for review'
              : 'No comparable quote yet'
          }}</strong
          ><span>{{
            quotes().length
              ? 'Open Sourcing Economics to compare authoritative scenarios and sensitivity.'
              : 'Record supplier pricing before comparing options.'
          }}</span
          ><a routerLink="/intelligence/sourcing-economics">Compare scenarios</a>
        </div>
      </section>
      <section id="negotiation" class="panel evidence-panel">
        <h2>Negotiation history</h2>
        <p>Negotiation rounds are append-only review records; no supplier message is sent.</p>
      </section>
      <section id="sensitivity" class="panel evidence-panel">
        <h2>Sensitivity analysis</h2>
        <p>
          Review only the dimensions supported by the authoritative 13F/13G calculation. Unknown or
          stale inputs remain visible.
        </p>
        <a routerLink="/intelligence/sourcing-economics">Review sensitivity</a>
      </section>
      <section id="capital" class="panel evidence-panel">
        <h2>Capital and cash timeline</h2>
        <p>
          Capital means the costs included by the current model. Advertising, marketplace fees,
          returns, and working capital are excluded unless explicitly modeled.
        </p>
        <a routerLink="/intelligence/sourcing-economics">Review capital requirement</a>
      </section>
      <section id="critic" class="panel evidence-panel">
        <h2>Critic findings</h2>
        <p>
          Surface missing evidence, stale assumptions, margin risk and review blockers before a
          decision.
        </p>
      </section>
      <section id="concentration" class="panel evidence-panel">
        <h2>Supplier concentration</h2>
        <p>
          {{
            supplierOptions().length > 1
              ? 'Multiple source records exist; they may represent the same company. Review canonical supplier identities before comparing concentration.'
              : supplierOptions().length === 1
                ? 'One product-related supplier record is available; independent supplier concentration is not established here.'
                : 'No product-related supplier records are available. Concentration is not established.'
          }}
        </p>
      </section>
      <section id="decisions" class="panel">
        <h2>Human sourcing decision</h2>
        <p>
          Proceed means launch preparation only. It never creates a purchase order, receipt,
          payment, listing, or supplier message.
        </p>
        <p>
          HUMAN selection does not make incomplete or incompatible quotes comparable. Review the
          exact quote version and record an evidenced cost basis in Economics; no cheapest/best
          designation or automatic quote-to-cost import is performed.
        </p>
        @if (!lastScenario()) {
          <app-blocked-state
            title="Complete enough economics to review a decision brief"
            reason="Review landed-cost inputs and evidence before recording a human sourcing decision."
          />
          <a routerLink="/intelligence/sourcing-economics">Open Decision Brief</a>
        }
        <form (submit)="$event.preventDefault(); createDecision()" class="form-grid">
          <label
            >Decision
            <select name="decision" [(ngModel)]="decision.decision">
              <option>hold</option>
              <option>request_negotiation</option>
              <option>request_requote</option>
              <option>approve_for_future_purchase</option>
              <option>reject</option>
            </select></label
          ><label class="check"
            ><input type="checkbox" name="confirm" [(ngModel)]="decision.confirmed" /> Confirm for
            human review</label
          ><button type="submit" [disabled]="busy() || !decision.confirmed">
            Record human decision
          </button>
        </form>
        <details class="advanced-panel">
          <summary>Advanced decision identifiers</summary>
          <label
            >Requirement ID
            <input name="decision-requirement" [(ngModel)]="decision.requirement_id"
          /></label>
          <label>Quote ID <input name="decision-quote" [(ngModel)]="decision.quote_id" /></label>
        </details>
      </section>
    </section>
  `,
  styles: [
    `
      :host {
        display: block;
        color: #082331;
      }
      .sourcing-page {
        padding: 2rem;
        max-width: 1400px;
        margin: auto;
      }
      .page-header {
        display: flex;
        justify-content: space-between;
        gap: 2rem;
        align-items: flex-start;
      }
      h1 {
        font-size: clamp(2rem, 4vw, 3.2rem);
        margin: 0.25rem 0;
      }
      .lede {
        color: #537084;
      }
      .metric-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
        gap: 1rem;
        margin: 2rem 0;
      }
      .metric-grid article {
        border: 1px solid #c7d9df;
        border-radius: 14px;
        padding: 1rem;
        background: #fff;
        min-height: 78px;
      }
      .metric-grid span {
        display: block;
        color: #537084;
      }
      strong {
        font-size: 1.8rem;
      }
      .tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 0.6rem;
        margin: 1rem 0 2rem;
      }
      .tabs a {
        border: 1px solid #8db3c2;
        border-radius: 999px;
        padding: 0.55rem 0.8rem;
        text-decoration: none;
      }
      .context-banner {
        display: none;
      }
      .context-summary,
      .blocked-banner,
      .next-action,
      .boundary-note,
      .economics-handoff,
      .comparison-callout,
      .empty-state,
      .success-note {
        display: grid;
        gap: 0.45rem;
        padding: 1rem;
        border-radius: 10px;
      }
      .context-summary {
        margin: 1rem 0;
        border: 1px solid #b7d6dc;
        background: #f3fbfb;
      }
      .context-title,
      .context-facts {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        align-items: center;
      }
      .context-facts span {
        padding: 0.3rem 0.55rem;
        border: 1px solid #c7d9df;
        border-radius: 999px;
        background: #fff;
      }
      .status-pill,
      .step-status {
        color: #075b6d;
        font-size: 0.75rem;
        font-weight: 800;
        letter-spacing: 0.08em;
      }
      .blocked-banner,
      .empty-state {
        border-left: 4px solid #d69e2e;
        background: #fff9e7;
      }
      .readiness {
        background: #f7fbfb;
      }
      .readiness-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
        gap: 0.75rem;
        margin: 1rem 0;
      }
      .readiness-grid article {
        display: grid;
        gap: 0.35rem;
        padding: 0.9rem;
        border: 1px solid #c7d9df;
        border-radius: 10px;
        background: #fff;
      }
      .readiness-grid strong {
        font-size: 1rem;
      }
      .readiness-grid small,
      .field-help,
      .hint {
        color: #537084;
        font-size: 0.86rem;
      }
      .next-action,
      .economics-handoff,
      .comparison-callout,
      .boundary-note,
      .success-note {
        border-left: 4px solid #147d8c;
        background: #edf7f7;
      }
      .phase-tabs a {
        font-weight: 700;
      }
      #quotes {
        --vj-focus: var(--vj-color-brand-strong);
      }
      #comparison {
        --vj-focus: var(--vj-color-brand-strong);
        overflow-wrap: anywhere;
      }
      #comparison article strong {
        font-size: inherit;
      }
      #comparison h3,
      #comparison h4 {
        overflow-wrap: anywhere;
      }
      .workflow-step {
        scroll-margin-top: 1rem;
      }
      .step-heading {
        display: flex;
        gap: 0.75rem;
        align-items: center;
      }
      .step-heading h2 {
        margin: 0.1rem 0;
      }
      .step-heading .eyebrow {
        margin: 0;
      }
      .step-number {
        display: grid;
        place-items: center;
        width: 2rem;
        height: 2rem;
        border-radius: 50%;
        background: #165d75;
        color: #fff;
        font-weight: 800;
      }
      .step-status {
        margin-left: auto;
      }
      .advanced-panel {
        margin-top: 1rem;
        padding-top: 0.75rem;
        border-top: 1px solid #d6e0e5;
      }
      .advanced-panel summary {
        cursor: pointer;
        font-weight: 700;
      }
      .supplier-picker {
        display: grid;
        gap: 0.5rem;
        border: 1px solid #9dbac5;
        border-radius: 8px;
        padding: 0.75rem;
      }
      .supplier-picker legend {
        padding: 0 0.35rem;
        font-weight: 700;
      }
      .quote-list {
        display: grid;
        gap: 0.5rem;
        margin-top: 0.75rem;
      }
      .quote-list li {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        padding: 0.75rem;
        border: 1px solid #d6e0e5;
        border-radius: 8px;
      }
      .secondary-action {
        margin-top: 0.75rem;
        background: #fff;
        color: #165d75;
      }
      .technical-list {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: 0.75rem;
      }
      .technical-list div {
        padding: 0.75rem;
        border: 1px solid #d6e0e5;
        border-radius: 8px;
      }
      .technical-list dd {
        margin: 0.3rem 0 0;
        overflow-wrap: anywhere;
      }
      .panel {
        border: 1px solid #c7d9df;
        border-radius: 14px;
        padding: 1.25rem;
        margin: 1rem 0;
        background: #fff;
      }
      .panel h2 {
        margin-top: 0;
      }
      .form-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
        gap: 1rem;
        align-items: end;
      }
      label {
        display: grid;
        gap: 0.35rem;
      }
      input,
      select,
      button {
        font: inherit;
        padding: 0.65rem;
        border-radius: 8px;
        border: 1px solid #9dbac5;
      }
      button {
        background: #165d75;
        color: #fff;
        cursor: pointer;
      }
      button:disabled {
        opacity: 0.55;
      }
      .check {
        display: flex;
        align-items: center;
      }
      .error {
        background: #fff0f0;
        color: #a51f2a;
        padding: 1rem;
      }
      pre {
        overflow: auto;
        background: #f4f8f9;
        padding: 1rem;
      }
      @media (max-width: 600px) {
        .sourcing-page {
          padding: 1rem;
        }
        .page-header {
          flex-direction: column;
        }
      }
    `,
  ],
})
export class SourcingWorkspaceComponent {
  private readonly service = inject(IntelligenceService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly opportunities = inject(ProductOpportunityService);
  private readonly suppliers = inject(CrossMarketplaceService);
  private readonly destroyRef = inject(DestroyRef);
  private scopeEpoch = 0;
  private comparisonEpoch = 0;
  readonly comparison = signal<LegacyQuoteComparison | null>(null);
  readonly comparisonError = signal('');
  readonly comparisonLoading = signal(false);
  readonly savedComparison = signal<SavedQuoteComparison | null>(null);
  readonly savedComparisonBusy = signal(false);
  readonly savedComparisonError = signal('');
  readonly comparisonHistory = signal<Array<{ id: string; version: number; evaluated_at: string }>>(
    [],
  );
  readonly comparisonHistoryLoaded = signal(false);
  readonly recomputeParent = signal<string | null>(null);
  savedComparisonId = '';
  private savedEpoch = 0;
  private comparisonSaveKey = '';
  private readonly economicsSupplierId = signal<string | null>(null);
  private routeScope = '';
  readonly scopeError = signal('');
  readonly savedRFQs = signal<Record<string, unknown>[]>([]);
  private requirementKey = `requirement-${crypto.randomUUID()}`;
  private rfqKey = `rfq-${crypto.randomUUID()}`;
  readonly breadcrumbs: BreadcrumbItem[] = [
    { label: 'Intelligence', url: '/intelligence' },
    { label: 'Sourcing workspace' },
  ];
  readonly overview = signal<Record<string, unknown> | null>(null);
  readonly requirements = signal<Record<string, unknown>[]>([]);
  readonly quotes = signal<Record<string, unknown>[]>([]);
  readonly lastScenario = signal<Record<string, unknown> | null>(null);
  readonly rfqId = signal('');
  readonly error = signal('');
  readonly busy = signal(false);
  readonly selectedContext = signal<{
    id: string;
    name: string;
    product: string;
    category: string;
    marketplace: string;
    market: string;
    currency: string;
    budget: string;
    verification: string;
  } | null>(null);
  readonly supplierOptions = signal<Array<{ id: string; name: string }>>([]);
  readonly requirement = {
    product_id: '',
    opportunity_id: '',
    payload: {
      category: '',
      target_quantity: 1,
      target_unit: '',
      target_market: '',
      maximum_moq: null,
    },
  };
  readonly rfq = { requirement_id: '', supplier_ids_text: '', title: 'Local sourcing request' };
  readonly quote = {
    rfq_id: '',
    supplier_id: '',
    quote_reference: '',
    currency: 'INR',
    unit_price: null as string | number | null,
    moq: null as number | null,
  };
  quoteValidUntil = '';
  explicitTerms = false;
  readonly incoterms = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'DAP', 'DDP'];
  readonly commercialTerms = {
    unit: '',
    pack_size: null as number | null,
    pricing: 'FLAT',
    freight: 'UNKNOWN',
    incoterm: '',
    delivery_basis: '',
    lead_time_days: null as number | null,
    source_note: '',
  };
  readonly quoteTiers = [{ quantity: null as number | null, amount: '' }];
  readonly sample = { rfq_id: '', supplier_id: '', quantity: 1 };
  readonly scenario = {
    requirement_id: '',
    inputs: {
      unit_supplier_price: null as number | null,
      freight: null as number | null,
      selling_price: null as number | null,
      quantity: 1,
    },
  };
  readonly decision = { requirement_id: '', quote_id: '', decision: 'hold', confirmed: false };
  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('opportunity_id');
      const supplierIds = (params.get('supplier_ids') || params.get('supplier_id') || '')
        .split(',')
        .filter(Boolean);
      const key = `${id || ''}:${supplierIds.join(',')}`;
      if (key === this.routeScope) {
        const selectedRFQ = params.get('rfq_id') || '';
        if (selectedRFQ !== this.rfqId() && this.savedRFQs().length) {
          void this.selectRFQ(selectedRFQ);
        }
        return;
      }
      this.routeScope = key;
      const epoch = ++this.scopeEpoch;
      this.resetComparability();
      this.busy.set(false);
      this.error.set('');
      this.requirementKey = `requirement-${crypto.randomUUID()}`;
      this.rfqKey = `rfq-${crypto.randomUUID()}`;
      this.selectedContext.set(null);
      this.economicsSupplierId.set(null);
      this.supplierOptions.set([]);
      this.scopeError.set('');
      this.requirements.set([]);
      this.savedRFQs.set([]);
      this.quotes.set([]);
      this.lastScenario.set(null);
      this.requirement.product_id = '';
      this.requirement.opportunity_id = '';
      this.rfq.requirement_id = '';
      this.rfq.supplier_ids_text = '';
      this.rfqId.set('');
      this.quote.rfq_id = '';
      this.quote.supplier_id = '';
      this.quote.unit_price = null;
      this.quote.moq = null;
      this.quoteValidUntil = '';
      this.decision.quote_id = '';
      this.decision.requirement_id = '';
      this.decision.confirmed = false;
      this.scenario.requirement_id = '';
      this.scenario.inputs.unit_supplier_price = null;
      this.scenario.inputs.freight = null;
      this.scenario.inputs.selling_price = null;
      if (id) void this.prepareCanonicalScope(id, supplierIds, epoch);
      else void this.load(epoch);
    });
  }
  private async prepareCanonicalScope(
    id: string,
    supplierIds: string[],
    epoch: number,
  ): Promise<void> {
    this.busy.set(true);
    try {
      const product = await this.opportunities.get(id);
      if (epoch !== this.scopeEpoch) return;
      this.selectedContext.set({
        id,
        name: product.name,
        product: product.name,
        category: product.category,
        marketplace: product.target_marketplace,
        market: product.target_region,
        currency: 'UNKNOWN',
        budget: '',
        verification: 'Not verified; review evidence',
      });
      if (product.lifecycle_status === 'archived' || !product.product_id)
        throw new Error('CATALOG_PRODUCT_REQUIRED');
      // SourcingRequirement supports a real Product FK, not ProductOpportunity in
      // its legacy opportunity_id column. Never cast one identity into another.
      this.requirement.product_id = product.product_id;
      this.requirement.payload.category = product.category;
      this.requirement.payload.target_market = product.target_region;
      const result = await this.suppliers.researchResults(id);
      if (epoch !== this.scopeEpoch) return;
      const eligible = result['suppliers'] as Array<{ id: string }>;
      if (supplierIds.some((sid) => !eligible?.some((row) => row.id === sid)))
        throw new Error('SUPPLIER_CONTEXT_MISMATCH');
      const details = await Promise.all(supplierIds.map((sid) => this.suppliers.detail(sid)));
      if (epoch !== this.scopeEpoch) return;
      this.economicsSupplierId.set(supplierIds.length === 1 ? supplierIds[0] : null);
      this.supplierOptions.set(
        details.flatMap((supplier) =>
          supplier.identity.supplier_ids.map((sourceId, index) => ({
            id: sourceId,
            name: `${supplier.display_name} · source identity ${index + 1} (unverified)`,
          })),
        ),
      );
      await this.load(epoch);
      if (epoch !== this.scopeEpoch) return;
      const savedId = this.route.snapshot.queryParamMap.get('rfq_id');
      if (savedId) await this.selectRFQ(savedId);
    } catch {
      if (epoch === this.scopeEpoch)
        this.scopeError.set(
          'This product needs a valid Catalog product and product-related supplier identities before local quotation preparation. No other product, supplier, quote or cost basis was substituted. Return to the selected product; unknown terms remain UNKNOWN.',
        );
    } finally {
      if (epoch === this.scopeEpoch) this.busy.set(false);
    }
  }
  activateSection(event: Event, sectionId: string): void {
    event.preventDefault();
    document.getElementById(sectionId)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }
  toggleSupplier(id: string): void {
    const ids = this.rfq.supplier_ids_text
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    const next = ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
    this.rfq.supplier_ids_text = next.join(',');
  }
  supplierLabel(id: unknown): string {
    return (
      this.supplierOptions().find((supplier) => supplier.id === id)?.name || 'Supplier evidence'
    );
  }
  economicsQuery(): Record<string, string> {
    const context = this.selectedContext();
    return context
      ? {
          opportunity_id: context.id,
          product: context.product,
          marketplace: context.marketplace,
          market: context.market,
          ...(this.economicsSupplierId() ? { supplier_id: this.economicsSupplierId()! } : {}),
        }
      : {};
  }
  private async load(epoch = this.scopeEpoch): Promise<void> {
    try {
      const overview = await this.service.sourcingOverview();
      const rows =
        ((await this.service.sourcingRequirements())['items'] as Record<string, unknown>[]) ?? [];
      if (epoch !== this.scopeEpoch) return;
      this.overview.set(overview);
      this.requirements.set(
        this.requirement.product_id
          ? rows.filter((row) => row['product_id'] === this.requirement.product_id)
          : [],
      );
      const current = this.requirements()[0];
      if (!this.rfq.requirement_id && typeof current?.['id'] === 'string') {
        this.rfq.requirement_id = current['id'];
        this.scenario.requirement_id = current['id'];
        this.decision.requirement_id = current['id'];
      }
      const drafts = await this.service.sourcingRFQs();
      if (epoch !== this.scopeEpoch) return;
      const ids = new Set(this.requirements().map((row) => row['id']));
      this.savedRFQs.set(
        ((drafts['items'] as Record<string, unknown>[]) || []).filter((row) =>
          ids.has(row['requirement_id']),
        ),
      );
    } catch {
      this.error.set('Sourcing data is unavailable. Check the authenticated API connection.');
    }
  }
  async createRequirement(): Promise<void> {
    if (!this.requirement.product_id || this.scopeError()) return;
    const epoch = this.scopeEpoch;
    await this.run(async () => {
      const response = await this.service.createSourcingRequirement({
        ...this.requirement,
        opportunity_id: null,
        idempotency_key: this.requirementKey,
      });
      if (epoch !== this.scopeEpoch) return;
      await this.load();
      const current = response['requirement'] as Record<string, unknown>;
      if (typeof current?.['id'] === 'string') {
        this.rfq.requirement_id = current['id'];
        this.scenario.requirement_id = current['id'];
        this.decision.requirement_id = current['id'];
      }
    });
  }
  async createRFQ(): Promise<void> {
    const epoch = this.scopeEpoch;
    if (!this.rfq.requirement_id) {
      const current = this.requirements()[0];
      this.rfq.requirement_id = typeof current?.['id'] === 'string' ? current['id'] : '';
    }
    if (!this.rfq.requirement_id || !this.rfq.supplier_ids_text) {
      this.error.set(
        'Confirm a requirement and explicitly select at least one product-related supplier record before preparing a local RFQ draft.',
      );
      return;
    }
    await this.run(async () => {
      const requirement = this.requirements().find((row) => row['id'] === this.rfq.requirement_id);
      if (
        !requirement ||
        this.rfq.supplier_ids_text
          .split(',')
          .some((id) => !this.supplierOptions().some((row) => row.id === id))
      )
        throw new Error('SOURCING_SCOPE_MISMATCH');
      const response = await this.service.createRFQ({
        requirement_id: this.rfq.requirement_id,
        requirement_version: requirement['current_version'],
        title: this.rfq.title,
        supplier_ids: this.rfq.supplier_ids_text
          .split(',')
          .map((v) => v.trim())
          .filter(Boolean),
        idempotency_key: this.rfqKey,
        payload: {},
      });
      if (epoch !== this.scopeEpoch) return;
      const saved = response['rfq'] as Record<string, unknown>;
      if (typeof saved?.['id'] === 'string') {
        await this.load();
        await this.selectRFQ(saved['id']);
      }
    });
  }
  async createQuote(): Promise<void> {
    const epoch = this.scopeEpoch;
    const selectedRFQ = this.rfqId();
    if (this.quote.unit_price === null || this.quote.moq === null) {
      this.error.set('Enter a supplier unit price and MOQ before recording a quote.');
      return;
    }
    this.quote.rfq_id ||= this.rfqId();
    if (
      !this.quote.rfq_id ||
      this.quote.rfq_id !== this.rfqId() ||
      !this.supplierOptions().some((row) => row.id === this.quote.supplier_id)
    ) {
      this.error.set('Prepare an RFQ before recording a supplier quote.');
      return;
    }
    await this.run(async () => {
      const request = {
        ...this.quote,
        currency: this.quote.currency.trim().toUpperCase(),
        valid_until: this.quoteValidUntil.trim() || null,
        ...(this.explicitTerms
          ? {
              commercial_terms: {
                ...this.commercialTerms,
                unit: this.commercialTerms.unit || null,
                incoterm: this.commercialTerms.incoterm || null,
                delivery_basis: this.commercialTerms.delivery_basis || null,
                price_tiers:
                  this.commercialTerms.pricing === 'TIERS'
                    ? this.quoteTiers.map((t) => ({ ...t }))
                    : [],
              },
              expected_previous_version: Math.max(
                0,
                ...this.quotes()
                  .filter((r) => r['supplier_id'] === this.quote.supplier_id)
                  .map((r) => Number(r['version']) || 0),
              ),
            }
          : {}),
      };
      const digest = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(
          JSON.stringify({ ...request, expected_previous_version: undefined }),
        ),
      );
      const replayKey =
        'seller-quote-' +
        Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
      await this.service.createSourcingQuote({
        ...request,
        idempotency_key: replayKey,
        lines: [],
        payload: { input_method: 'SELLER_ENTERED', verification: 'UNVERIFIED' },
        evidence_refs: [],
      });
      if (epoch !== this.scopeEpoch || selectedRFQ !== this.rfqId()) return;
      this.comparisonEpoch++;
      this.comparison.set(null);
      this.comparisonLoading.set(false);
      const saved = this.savedComparison();
      if (saved)
        this.savedComparison.set({
          ...saved,
          freshness: {
            status: 'UNKNOWN',
            reasons: [
              'Quotes changed locally. Refresh this saved snapshot to check its dependencies; its result is unchanged.',
            ],
          },
        });
      await this.refreshQuotes();
    });
  }
  async loadQuotes(): Promise<void> {
    await this.run(() => this.refreshQuotes());
  }
  quoteValidity(row: Record<string, unknown>): string {
    const value = row['valid_until'];
    const expiry = typeof value === 'string' ? Date.parse(value) : NaN;
    if (!Number.isFinite(expiry)) return 'Validity UNKNOWN — do not assume current';
    return expiry < Date.now()
      ? 'EXPIRED — do not use as current terms'
      : 'Within recorded expiry; still unverified';
  }
  private async refreshQuotes(): Promise<void> {
    const epoch = this.scopeEpoch;
    const rfqIds = new Set(this.savedRFQs().map((row) => row['id']));
    const rows =
      ((await this.service.sourcingQuotes())['items'] as Record<string, unknown>[]) ?? [];
    if (epoch !== this.scopeEpoch) return;
    this.quotes.set(
      rows.filter(
        (row) =>
          rfqIds.has(row['rfq_id']) &&
          this.supplierOptions().some((supplier) => supplier.id === row['supplier_id']),
      ),
    );
  }
  async selectRFQ(id: string): Promise<void> {
    this.resetComparability();
    if (id && !this.savedRFQs().some((row) => row['id'] === id)) {
      this.scopeError.set(
        'This pricing draft does not belong to the current product. No alternative was selected.',
      );
      return;
    }
    this.rfqId.set(id);
    this.quote.rfq_id = id;
    this.sample.rfq_id = id;
    await this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { rfq_id: id || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    await this.refreshQuotes();
  }
  private resetComparability(): void {
    ++this.comparisonEpoch;
    this.comparison.set(null);
    this.comparisonError.set('');
    this.comparisonLoading.set(false);
    ++this.savedEpoch;
    this.savedComparison.set(null);
    this.comparisonHistory.set([]);
    this.comparisonHistoryLoaded.set(false);
    this.savedComparisonBusy.set(false);
    this.savedComparisonError.set('');
    this.recomputeParent.set(null);
    this.savedComparisonId = '';
    this.comparisonSaveKey = '';
  }
  async reviewComparability(): Promise<void> {
    const id = this.rfqId();
    if (
      this.comparisonLoading() ||
      this.savedComparisonBusy() ||
      this.scopeError() ||
      !id ||
      !this.savedRFQs().some((row) => row['id'] === id)
    )
      return;
    const epoch = ++this.comparisonEpoch;
    this.comparisonLoading.set(true);
    this.comparisonError.set('');
    this.comparison.set(null);
    try {
      const result = legacyQuoteComparison(await this.service.compareSourcingQuotes(id), id);
      if (epoch !== this.comparisonEpoch || id !== this.rfqId()) return;
      if (!result) throw new Error('COMPARISON_CONTRACT_UNAVAILABLE');
      this.comparison.set(result);
      this.comparisonSaveKey = `saved-comparison-${crypto.randomUUID()}`;
      this.recomputeParent.set(null);
    } catch (error) {
      if (epoch !== this.comparisonEpoch || id !== this.rfqId()) return;
      this.comparisonError.set(
        error instanceof HttpErrorResponse && error.status === 404
          ? 'This pricing draft is unavailable in the current owner context. No alternative quote was substituted.'
          : 'Quote comparability could not be established safely. Refresh this product and its exact saved draft, then retry. An older currency-only response is not evidence of comparability.',
      );
    } finally {
      if (epoch === this.comparisonEpoch) this.comparisonLoading.set(false);
    }
  }
  canSaveComparison(): boolean {
    const version = this.savedRFQs().find((r) => r['id'] === this.rfqId())?.['version'];
    return (
      !!this.comparison()?.evaluation_fingerprint &&
      !!this.requirement.product_id &&
      !!this.rfqId() &&
      Number.isInteger(version) &&
      Number(version) > 0 &&
      !this.scopeError() &&
      !this.comparisonLoading() &&
      !this.savedComparisonBusy() &&
      !this.busy()
    );
  }
  async saveCurrentComparison(): Promise<void> {
    if (!this.canSaveComparison()) return;
    const epoch = this.savedEpoch,
      id = this.rfqId(),
      product = this.requirement.product_id;
    const fingerprint = this.comparison()!.evaluation_fingerprint!;
    const request = {
      product_id: product,
      expected_rfq_version: this.savedRFQs().find((r) => r['id'] === id)!['version'],
      expected_evaluation_fingerprint: fingerprint,
      idempotency_key: this.comparisonSaveKey,
      recompute_of: this.recomputeParent(),
    };
    this.savedComparisonBusy.set(true);
    this.savedComparisonError.set('');
    try {
      const value = await this.service.saveSourcingComparison(id, request);
      if (epoch !== this.savedEpoch) return;
      const saved = savedQuoteComparison(value, product, id);
      if (
        !saved ||
        saved.payload.projection.evaluation_fingerprint !== fingerprint ||
        saved.recompute_of !== request.recompute_of
      )
        throw new Error('SAVED_COMPARISON_CONTEXT_MISMATCH');
      this.savedComparison.set(saved);
      this.savedComparisonId = saved.id;
    } catch (error) {
      if (epoch === this.savedEpoch) {
        const response: unknown = error instanceof HttpErrorResponse ? error.error : null;
        const detail =
          typeof response === 'object' && response !== null && 'detail' in response
            ? response.detail
            : null;
        const versionMissing =
          typeof detail === 'object' &&
          detail !== null &&
          'code' in detail &&
          detail.code === 'QUOTE_VERSION_EVIDENCE_UNAVAILABLE';
        this.savedComparisonError.set(
          versionMissing
            ? 'An original quote version or evidence snapshot is missing or inconsistent. Record or review a new explicit quote version in Quotes; retrying the same preview cannot repair history. No saved comparison was changed.'
            : error instanceof HttpErrorResponse && error.status === 409
              ? 'The reviewed dependencies or save key changed. Review the exact current comparison again, then explicitly save; no history was overwritten.'
              : 'Comparison was not confirmed saved. Check the API and required schema migration, then retry the same reviewed action. No approval was performed.',
        );
      }
    } finally {
      if (epoch === this.savedEpoch) this.savedComparisonBusy.set(false);
    }
  }
  async loadComparisonHistory(): Promise<void> {
    if (!this.rfqId() || this.savedComparisonBusy()) return;
    const epoch = this.savedEpoch,
      id = this.rfqId(),
      product = this.requirement.product_id;
    this.savedComparisonBusy.set(true);
    this.savedComparisonError.set('');
    try {
      const response = await this.service.sourcingComparisonHistory(id);
      if (epoch !== this.savedEpoch) return;
      const rows = response['items'];
      if (
        !Array.isArray(rows) ||
        !rows.every(
          (r: unknown) =>
            typeof r === 'object' &&
            r !== null &&
            'id' in r &&
            typeof r.id === 'string' &&
            'rfq_id' in r &&
            r.rfq_id === id &&
            'product_id' in r &&
            (!product || r.product_id === product) &&
            'version' in r &&
            Number.isInteger(r.version) &&
            'evaluated_at' in r &&
            typeof r.evaluated_at === 'string',
        )
      )
        throw new Error('HISTORY_SCOPE_MISMATCH');
      this.comparisonHistory.set(
        rows as Array<{ id: string; version: number; evaluated_at: string }>,
      );
      this.comparisonHistoryLoaded.set(true);
    } catch {
      if (epoch === this.savedEpoch)
        this.savedComparisonError.set(
          'Saved history is unavailable or mismatched; this is not an empty result. Check the API and schema migration.',
        );
    } finally {
      if (epoch === this.savedEpoch) this.savedComparisonBusy.set(false);
    }
  }
  async openSavedComparison(id: string): Promise<void> {
    if (this.savedComparisonBusy()) return;
    if (!/^[a-f0-9-]{36}$/i.test(id.trim())) {
      this.savedComparisonError.set(
        'Enter an exact saved comparison UUID. No alternative was selected.',
      );
      return;
    }
    const epoch = this.savedEpoch,
      rfq = this.rfqId(),
      product = this.requirement.product_id;
    this.savedComparisonBusy.set(true);
    this.savedComparisonError.set('');
    try {
      this.savedComparison.set(null);
      const raw = await this.service.sourcingComparisonSnapshot(id.trim());
      if (epoch !== this.savedEpoch) return;
      const saved = savedQuoteComparison(raw, product, rfq);
      if (!saved || saved.id !== id.trim()) throw new Error('SAVED_SCOPE_MISMATCH');
      this.savedComparison.set(saved);
      this.savedComparisonId = saved.id;
    } catch {
      if (epoch === this.savedEpoch)
        this.savedComparisonError.set(
          'That saved comparison is unavailable or belongs to another scope. No other Product or version was substituted.',
        );
    } finally {
      if (epoch === this.savedEpoch) this.savedComparisonBusy.set(false);
    }
  }
  async recomputeSavedComparison(): Promise<void> {
    const saved = this.savedComparison();
    if (
      !saved ||
      this.savedComparisonBusy() ||
      saved.product_id !== this.requirement.product_id ||
      saved.rfq_id !== this.rfqId() ||
      this.scopeError()
    )
      return;
    await this.reviewComparability();
    if (this.comparison() && this.savedComparison()?.id === saved.id)
      this.recomputeParent.set(saved.id);
  }
  async createSample(): Promise<void> {
    await this.run(async () => {
      await this.service.createSampleRequest(this.sample);
    });
  }
  async calculate(): Promise<void> {
    const inputs = this.scenario.inputs;
    if (
      inputs.unit_supplier_price === null ||
      inputs.freight === null ||
      inputs.selling_price === null
    ) {
      this.error.set(
        'Enter supplier price, freight, and selling price before calculating economics.',
      );
      return;
    }
    await this.run(async () => {
      this.lastScenario.set(
        await this.service.createCostScenario({ name: 'BASE', currency: 'INR', ...this.scenario }),
      );
    });
  }
  async createDecision(): Promise<void> {
    await this.run(async () => {
      await this.service.createSourcingDecision({
        ...this.decision,
        classification: 'review_required',
        critic: [],
      });
    });
  }
  private async run(work: () => Promise<void>): Promise<void> {
    if (this.busy() || this.scopeError()) return;
    const epoch = this.scopeEpoch;
    this.busy.set(true);
    this.error.set('');
    try {
      await work();
    } catch (error) {
      if (epoch !== this.scopeEpoch) return;
      this.error.set(
        error instanceof HttpErrorResponse && error.status === 409
          ? 'The saved requirement, pricing draft or replay changed. Reload this product and review the current version before preparing a new explicit request. No approval or supplier contact was performed.'
          : error instanceof HttpErrorResponse && error.status === 422
            ? 'Check supplier, currency, price (maximum 4 decimals), MOQ and expiry; explicit terms also need an evidence reference and unique increasing tier thresholds. Leave unknown terms blank; do not invent them.'
            : 'The sourcing operation could not be completed safely. Check the authenticated API, then reload this product and its saved local draft before retrying.',
      );
    } finally {
      if (epoch === this.scopeEpoch) this.busy.set(false);
    }
  }
}
