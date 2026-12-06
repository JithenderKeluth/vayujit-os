# VEX-014-A — Legacy quote integrity gate

19 November 2026. Parent VEX-014's original audit acceptance/status remains unchanged. This is one bounded package, not a new quote, FX, ranking, procurement or approval engine. Existing selected-goal, handoff, trust-copy, mobile logout and auth-boundary fixes remain; real server-session invalidation stays unverified and backup certification parked.

## Pre-edit trace and plan

### First loss and downstream trace

`QuoteCreate` → `create_quote` → `SupplierQuote` / immutable `SupplierQuoteVersion` and optional `SupplierQuoteLine` → `GET /intelligence/sourcing/rfqs/{id}/compare` (alias `/quotes/compare/{id}`) → `compare_quotes`. Creation already checks owner, RFQ supplier membership, positive MOQ/nonnegative price, and serializes PostgreSQL idempotency/version allocation. **The first comparison loss is `len(currencies) <= 1`: empty, single, expired or incompatible same-currency rows are labelled comparable.**

The normal `/intelligence/sourcing` workspace scopes requirements/RFQs/quotes to the selected Product and supplier source identities. It currently lists original quote price/version/expiry, never selects a winner, and sends sellers to `/intelligence/sourcing-economics`. The existing `IntelligenceService.compareSourcingQuotes` is unused by that screen. Legacy `scores/evaluate` accepts explicit scoring inputs independently, not the comparison response; `create_decision` is HUMAN-controlled and does not normalize quote terms. Canonical supplier comparison/shortlisting is separate. Economics deliberately requires explicit versioned input snapshots rather than auto-importing legacy quote prices. No comparison response is authority to purchase, contact, publish or certify a supplier.

### Field/authority map

| Dimension | Authority available now | Bounded treatment / normalization limitation |
| --- | --- | --- |
| Requested quantity | RFQ pins `requirement_id/requirement_version`; `SourcingRequirementVersion.payload.target_quantity` | Read exact pinned version, never current requirement or quote MOQ as substitute; preserve original value and version. Missing/nonpositive/invalid value explicit |
| Applicable tier | Canonical `SupplierCommercialTerm.price_tiers`, response-review accepted `quantity_tiers`; no typed FK/mapping from legacy quote | Legacy tier applicability UNKNOWN even if arbitrary payload uses plausible keys. No invented tier range contract or price selection at boundaries |
| UOM / pack / conversion | Canonical `SupplierProduct.specifications` / `moq_unit`, canonical economic `quantity_unit`; legacy scalar price has no typed basis | Explicit UNKNOWN; no assumed each/pack size/unit conversion. No direct normalized unit price |
| Currency / FX | `SupplierQuote.currency`, original stored Decimal price; canonical `FXRateSnapshot` / calculation lineage elsewhere | Report same/different/missing currency but do not confuse same currency with full comparability. No FX inference from generic payload; explicit source/date linkage and conversion deferred |
| MOQ | Legacy positive `moq` without unit basis | Preserve original; unknown unit basis prevents requested-quantity eligibility claim; never interpret MOQ as quantity/tier |
| Freight / delivery | Optional generic quote lines/payload; canonical component inclusion/basis/logistics snapshots elsewhere | UNKNOWN legacy basis, not free/zero/included; RFQ requested incoterm is not proof the supplier accepted it |
| Lead time | Canonical `SupplierCommercialTerm.production_lead_days` / supplier product; no legacy typed linkage | UNKNOWN, not quote age, expiry interval or delivery estimate |
| Validity / version | Legacy quote date, nullable expiry, status, supplier/version; append-only version snapshots | Expired/unknown/future/invalid dates and superseded versions explicit; keep history, no fallback to an older price when latest terms expire |

Existing canonical `supplier_comparison_service._product_comparability`, `_scenario_scope`, `_metric_comparisons` and snapshot fingerprints preserve product/unit/quantity/currency/calculation/freight/tax/duty distinctions. `economic_calculation_service` uses Decimal, explicit bases/FX source snapshots and original-plus-normalized lineage. Reuse these in a future supported bridge; do not copy them into a second calculator or treat their mere existence as proof that legacy quotes contain those fields. No full canonical tier/FX certification is claimed here.

### Scope and acceptance before editing

Stable child ID **VEX-014-A-LEGACY-GATE**. The smallest coherent correction is an owner-scoped, read-only fail-closed legacy comparison projection:

1. Check the exact owned RFQ and pinned requirement snapshot. Preserve all quote versions and original Decimal values (including exact string representation), raw payload/evidence references and dates; add source/version lineage.
2. Return versioned structured per-dimension explanations for insufficient candidates, missing/invalid requested quantity, missing tier/unit/pack/FX/freight/lead-time basis, conflicting currency and expired/unknown/superseded terms. Legacy normalized values remain null with `NOT_PERFORMED` provenance. No best/cheapest/ranking eligibility when commercial basis is unestablished. No new schemas, migrations, typed payload keys or guessed conversions.
3. Add an explicit keyboard-accessible “Review quote comparability” read action to the existing scoped RFQ UI. Display the server projection, treat old/malformed responses conservatively, expose recovery/Economics link with product context. Keep HUMAN selection available only through existing rules while stating that selection does not establish equivalence, normalize costs or authorize execution. Do not rewrite score/decision/economic authorities.
4. Guard comparison loading against RFQ/Product switches and delayed errors, duplicate read clicks and stale response envelopes. No previous result may appear as another RFQ's evidence.
5. Non-database tests: original defect reproduction; pure projection/service/route tests with synthetic sessions (no real auth/database), Decimal preservation, missing/currency/expired/superseded cases and quantity/MOQ/tier boundaries that must remain UNKNOWN. Reuse canonical pure comparison checks for supported comparable/incompatible examples, explicitly separate from unsupported legacy positive normalization. Angular + actual desktop/mobile keyboard/axe fixture replay, build/static checks and affected regressions.

### Explicit remaining full acceptance

This phase **cannot make a legacy quote fully comparable**: the contract lacks authoritative tier/unit/pack/delivery/FX-source links. Comparable fully normalized legacy offers, cross-unit or FX arithmetic, accepted tier boundaries and real database snapshot/concurrency persistence require a later typed canonical bridge plus applicable integration authorization. It is valid for every old legacy row to remain ineligible for direct price ranking; this prevents false success rather than manufacturing a positive case. Original quoted prices remain evidence, not normalized costs. No new permanent data or database lifecycle is authorized.

### Safe execution boundary

Read-only inspection found a running non-QA development API with auto-reload. Backend source edits await the requested narrowly scoped pause/restore authorization. No PostgreSQL/Docker/database/resource permission is inferred. Source repro, audit, UI/test preparation and non-database work can proceed without changing that process or protected configuration.

## Results

**VEX-014-A-LEGACY-GATE: IMPLEMENTED / VERIFIED OFFLINE. Full VEX-014: PARTIAL, NOT CLOSED.** The three pre-edit source reproductions all confirmed the currency-only defect. The corrected read projection never claims a normalized legacy price, winner or fully comparable pair without authoritative commercial basis.

### Implementation and architecture

- `apps/api/vayujit_api/intelligence/legacy_quote_comparability.py`: pure read projection; nine dimension explanations, exact stored Decimal strings, original payload/evidence/lines, pinned quantity/version and deterministic source fingerprint. Unknown timezone/validity remains unknown; expired/superseded/conflicting terms remain visible. Evaluation reuses the existing legacy expiry boundary (`expiry < now`), not an invented inclusive-expiry rule.
- `apps/api/vayujit_api/intelligence/sourcing_service.py`: only `compare_quotes` changed. Resolve the exact owned RFQ and pinned requirement version; owner-filter and deterministically order quotes/lines. No writes. Original legacy envelope retained alongside the versioned integrity projection. Both existing routes reuse this function.
- `apps/web/src/app/intelligence/legacy-quote-comparison.ts` and `sourcing-workspace.component.ts`: guarded DTO presentation and explicit read action in the normal Sourcing workspace. Reject wrong/old/malformed/contradictory envelopes. Display original, not normalized, prices and per-dimension limitations; never best/cheapest. Duplicate reads and delayed RFQ/Product responses cannot replace the current selection. Query-only navigation, Back/Forward and reload use exact RFQ identity. Economics receives the Product and, only when exactly one canonical supplier was validated, its canonical ID; SupplierSource IDs or an arbitrary first supplier are never substituted. No quote price is imported into Economics.
- HUMAN decisions, generic legacy scoring and canonical supplier comparison/calculators remain their existing independent authorities. This projection neither gates a new business action nor makes an existing HUMAN choice evidence of equivalence. No schema, migration, approval or provider changes.

### Executed evidence (19 November 2026 local date)

| Check | Actual result | Evidence / scope |
| --- | --- | --- |
| Original source defect | 3 reproduced | `tmp/qa-vex014-evidence/source-before-1795036250191/report.json`; actual old function with synthetic query/session, not PostgreSQL |
| Isolated backend/source/route regressions | **39 PASS, 0 fail, 0 skip** | `tmp/qa-vex014-evidence/backend-1795039515906/report.json`; 34 new cases plus 5 existing pure economics regressions. Real unmodified source functions/ASGI routes, synthetic auth and query session; imports of app/config/database denied in accepted runs |
| Full Angular | **552 PASS, 97 files** | `npm.cmd test --workspace apps/web`; includes 15 new comparison tests and existing sourcing/economics/earlier-fix tests |
| Focused sourcing/economics | **30 PASS, 4 files** | Include comparison, workspace, economics-workspace and sourcing-scenarios specs; subset, not additional to full Angular total |
| QA harness | **224 PASS, 0 fail, 0 skip** | `npm.cmd run qa:unit`; includes 6 new source/isolation/baseline checks |
| Actual compiled Angular Chrome | **24 groups PASS, 0 FAIL** | `tmp/qa-vex014-evidence/browser-1795039043325/report.json`; Chrome 157.0.8103.78, 1440×1000 and 390×844, synthetic authenticated fixture/API, no PostgreSQL |
| Scoped accessibility | **10 axe scans: 0 violations, 0 incomplete** | Same browser report; incomplete/incompatible/expired/empty/precision at both widths. Authored comparison focus `#075462` on white, solid 3px, **8.559089262681107:1**, SC 1.4.11 scoped measurement only |
| TypeScript / lint | PASS / 0 errors, 2 historical warnings | `tsc -p apps/web/tsconfig.app.json --noEmit`; lint warnings only existing campaign catch-up/reschedule lifecycle interfaces |
| Production build | PASS | `ng build --output-path ../../tmp/qa-vex014-build`; initial bundle 426.95 kB; no full-repository bundle-budget claim |
| Python quality | PASS | Explicit API Ruff/Black configuration on four changed Python files; strict mypy **new pure module only**; compileall changed files. Not repository-wide strict typing certification |

Browser assertions cover keyboard Enter/Space, named disclosure and horizontal evidence-region keyboard access, visible focus, exact stored price strings, all five projections, invalid/old response, owner-unavailable 404, backend 503, duplicate read, delayed RFQ A response after B, query-only selection/history, reload, missing RFQ and downstream Product/sole canonical supplier identity with no cost import. Screenshots `{1440,390}-{incomplete,incompatible,expired,empty,precision}.png` and both trace ZIPs are in the browser evidence directory. Mobile final screenshot was visually inspected. Both owned HTTP fixture servers report stopped; browser closed; no off-origin requests, page errors or fixture business writes recorded.

### Findings during verification and retest

The first keyboard focus assertion measured the button after focus had moved to the disclosure; it was corrected to restore keyboard focus, without changing an assertion threshold. A subsequent mobile scan found a genuine serious `scrollable-region-focusable` violation on original-evidence JSON: added a named, focusable region, then retested. A mobile long status heading generated an axe contrast incomplete; local wrapping resolved the rendered geometry, with rules/scope unchanged. Locally inherited oversized `strong` text was reduced to the article's normal font size. Final scans above are after these corrections; earlier failed/incomplete artifacts remain preserved. A test callback's unsafe implicit return was corrected; final full lint has no errors.

An early source-test attempt was **rejected**, despite assertions passing, because the package initializer indirectly imported application config/database modules. No database fixture/query was executed. The accepted harness now loads the pure module directly and denies those imports before executing extracted service/route helpers; do not use the rejected run as database-isolation evidence.

### Process and preservation boundary

The owner explicitly approved the temporary normal API pause/restore. Exact captured process family/creation times were checked using the existing process-security helper; only that family was paused during Python source edits. `tmp/qa-vex014-evidence/api-pause-state.json` records pause and resume. The normal API was restored (root PID 50016), direct no-proxy `/health/live` returned `alive`, and native `netstat` independently confirmed a loopback port-8000 listener in that restored family. Windows CIM TCP inventory inconsistently reported absence despite successful native/HTTP checks; initial health was not tested, so no original API outage is inferred. The one-use pause helper is not a general process-management facility.

No QA database lifecycle, SQL fixture, permanent/golden data command, Docker change or external provider operation was run. Restoring the normal API invokes its ordinary existing startup behavior; this is not an independent proof of unchanged permanent database contents. Prior handoff, selected-goal, trust-copy, mobile logout and auth-boundary source fixes were preserved. Original 52 `items` canonical SHA256 remains `73cf8755f1df7e54f977b9e7af485d11808104554310c902623d56d91b0a1909`. No branch, commit or push. Parked backup certification remains parked.

### Exact reproduction commands and remaining acceptance

From repository root (local dependencies already installed):

```powershell
& apps/api/.venv/Scripts/python.exe -I qa/vex014_backend_check.py
npm.cmd test --workspace apps/web
npm.cmd run qa:unit
npm.cmd run lint --workspace apps/web
npm.cmd run build --workspace apps/web -- --output-path ../../tmp/qa-vex014-build
# Substitute the newly emitted backend report directory; source hashes must match.
node.exe qa/vex014-browser.mjs tmp/qa-vex014-evidence/backend-1795039515906/report.json
```

The normal application route is `/intelligence/sourcing?opportunity_id=<exact-id>&supplier_id=<canonical-id>&rfq_id=<exact-id>`; use **Review quote comparability**. Real data must not be added to reproduce these synthetic tests. The old source repro is retained pre-edit evidence and deliberately cannot pass against the repaired function. Test scripts do not grant database authority.

**Remaining full VEX-014 acceptance:** a typed, versioned link to canonical commercial terms/SupplierProduct/FX/delivery authorities; comparable normalized legacy offers and accepted-tier price selection; explicit FX source/date and cross-unit conversion; original quote-entry precision (current input float and stored Numeric(18,4) cannot reconstruct pre-storage precision); actual ORM/PostgreSQL/auth/owner filtering and transaction/concurrent-write/reconstruction proof. Updated `test_intelligence_sourcing_canonical.py` assertions are prepared but **NOT EXECUTED**, because a new lifecycle was not authorized. The read fingerprint is not an immutable review/authorization snapshot. Synthetic auth and reload prove URL context plus fixture readback, **not database persistence**.

Pure canonical product/cost-metric comparable/incompatible and Decimal delta cases passed; these are not positive fully normalized legacy quotes. Legacy quantity-tier boundary examples (1/99/100/101/499/500/501) deliberately remain UNKNOWN rather than pretending arbitrary payload keys are accepted terms. HUMAN selection stays available under existing rules but cannot confer comparability, cost evidence, provider authorization or publishing permission. Full application/WP7B manual accessibility, historical Ads 502, PostgreSQL timestamp attribution, financial-history limits and new-UI real server-session invalidation remain outside this result and unchanged.

**Next proposed package, not started:** define the smallest typed canonical commercial-term linkage, then implement one supported same-currency/same-unit tier comparison using existing calculation authority and preserved originals. Obtain applicable fresh guarded QA lifecycle authorization before persisted testing. Do not add FX, a new winner algorithm or a blanket legacy-payload promotion. Stop after the current offline integrity gate.

## Subsequent scoped increment — 19 November 2026

The preceding plan/results are preserved as the A snapshot. The next separately authorized package delivered [explicit seller-recorded identity-unit terms](vex-014-commercial-normalization.md) / [B results](vex-014-normalization-results.json) through the existing quote-entry/save/compare flow. A's pure gate remains byte-identical and never upgrades unstructured legacy records. A separate versioned recorded-price projection can order complete same-currency/same-unit/pack-one offers, with exact inclusive tiers/MOQ, matching delivery/freight, current validity and explicit lead time. This is **not a canonical commercial-term linkage or landed-cost/best-supplier approval**. Non-identity conversion, FX and real PostgreSQL concurrency/durable reconstruction remain open. Original A evidence and all historical gates are unchanged; full VEX-014 stays PARTIAL.
