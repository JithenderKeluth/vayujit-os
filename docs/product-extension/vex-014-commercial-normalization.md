# VEX-014-B — Explicit recorded-price normalization

19 November 2026 (Asia/Calcutta). Pre-edit plan; implementation results follow below. Preserve VEX-014-A's legacy integrity gate and the original 52-entry audit. No new database lifecycle is authorized. Backup remains parked.

## Audit and authoritative representation (before editing)

Normal flow: `QuoteCreate` → `create_quote` → owner/RFQ/supplier checks and PostgreSQL advisory locks → `SupplierQuote` plus immutable `SupplierQuoteVersion.snapshot` → existing compare routes → Sourcing workspace. Original quote payload/evidence/lines remain stored. Exact replay compares the submitted JSON snapshot; changed input requires a new quote version. RFQ pins `SourcingRequirementVersion.payload.target_quantity`.

`SupplierCommercialTerm.price_tiers` is generic JSON; reviewed supplier responses emit lower-bound `quantity`, `amount`, `unit`, `currency`, `source_claim`. They are a separate authority, not automatically equivalent to legacy quote fields. SupplierProduct has `moq_unit`; canonical economic inputs/FX/delivery snapshots and calculation versions remain separate. No safe implicit quote→commercial-term foreign key exists. Linking a different SupplierProduct or copying canonical calculator logic would broaden this package.

Saved synthetic A fixtures (`tmp/qa-vex014-evidence/backend-1795038158509/cases.json`) contain exact Decimal strings and unstructured/absent terms, not an established conversion contract. Permanent and unrelated saved records will not be queried. Real PostgreSQL saved-record inspection is unavailable under this package's lifecycle authorization. Read handling must explicitly support old records without the new contract.

| Dimension | Representation and bounded rule |
| --- | --- |
| Requested quantity/unit | Exact RFQ-pinned requirement `target_quantity` and new explicit `target_unit` payload value; no current requirement, quote MOQ or first quote fallback |
| Price/tier | Existing scalar price/currency; optional typed seller-entered `commercial_terms` request, stored in a reserved versioned quote-payload namespace and immutable submitted snapshot. Reuse lower-bound `quantity`/`amount` tier semantics explicitly: greatest inclusive threshold ≤ requested quantity; strictly ascending unique thresholds; no-tier only when FLAT is explicit |
| Unit/pack | Explicit quote unit and pack size. This increment supports identity conversion only (same PIECE/KG/LITRE/METRE and pack size 1). Record factor 1 and identity basis. PACK, multi-packs or differing units remain incompatible/unsupported; never infer a conversion |
| Currency/FX | Same currency only, across the complete eligible set. Cross-currency remains blocked even if arbitrary payload contains an alleged rate. A future explicit linked rate/date/source contract is required; no fallback exchange rate |
| MOQ | Existing quote MOQ in the explicitly declared quote unit; pinned quantity must meet MOQ and applicable tier threshold |
| Freight/delivery | Explicit INCLUDED or EXCLUDED plus existing incoterm vocabulary and exact seller-entered delivery basis. All comparable rows must match. EXCLUDED means recorded merchandise-price comparison only, not free freight or landed cost |
| Lead time | Explicit nonnegative lead-time days; unknown blocks eligibility, never inferred from expiry |
| Validity/version | Existing aware quote/expiry dates and latest version rules; no expired/superseded fallback. Explicit expected previous quote version on typed saves rejects stale preparation under the existing version lock |

## Smallest usable increment and plan

1. Add strict standalone typed quote terms and exact Decimal quote input (at existing Numeric(18,4) scale) without a migration. Reserve the payload namespace, validate on write/read, preserve originals and evidence; legacy requests remain accepted. Avoid changing idempotency for historical legacy submissions.
2. Add a separate normalized recorded-price projection layered over unchanged A output. Only explicit valid current same-basis rows become eligible. Record source quote/version, tier, requested quantity/unit, identity factor, currency, original/normalized amounts, rounding rule, calculation version and input fingerprint. Rank only two or more eligible distinct suppliers when the entire current set's required basis is established; ties remain ties. No best-supplier designation, HUMAN selection or Economics import.
3. Extend the normal quote form with an optional structured terms disclosure, explicit requirement unit, source/evidence note, tier rows and lead/freight/delivery inputs. Save uses the existing route and exact supplier/RFQ; show returned normalized projection alongside retained legacy diagnostics. Invalidate comparisons after saves; reject delayed saves/results after context changes. No alternate approval engine.
4. Execute production pure-module behavior plus real schema/service behavior using an isolated in-memory SQLAlchemy test database (if models can be safely isolated); label dialect and missing PostgreSQL locking/auth proof. Do not substitute AST extraction for those behavioral results. Add source-contract checks separately, Angular tests, actual compiled desktop/mobile keyboard/reload/error/axe fixture replay. All browser authentication/persistence remains synthetic unless separately authorized.

## Acceptance boundary

Usable result: two explicit same-currency/same-unit one-piece offers can be compared at the exact requested quantity with correct tier/MOQ, freshness and matching freight/delivery scope; originals remain visible. Unknown, ambiguous, invalid, expired, old, mismatched and stale updates fail closed. Ranking is recorded unit price only, never landed profitability, verified supplier quality or authorization to act.

Still outside this increment: non-identity unit/pack conversion; cross-currency FX with authoritative rate/date/source; canonical commercial-term/SupplierProduct link; tax/freight landed-cost normalization; full immutable comparison persistence/reconstruction and PostgreSQL concurrency. These remain explicit full VEX-014 gaps, not silently excluded acceptance criteria.

## Execution evidence

**VEX-014-B-RECORDED-IDENTITY — IMPLEMENTED / OFFLINE BEHAVIOR VALIDATED. Full VEX-014 remains PARTIAL.** This is a usable first normalization increment, not the entire commercial-term, landed-cost or live-provider acceptance.

### Implemented representation and lineage

`QuoteCreate.commercial_terms` is an optional strict `RecordedCommercialTerms` model. New writes cannot populate the reserved payload key directly. The server saves that validated object under `recorded_commercial_terms_v1`, with `SELLER_ENTERED_UNVERIFIED` provenance and the original exact scalar price string. Existing `SupplierQuoteVersion.snapshot` retains the submitted terms and precondition; evidence_refs and generic payload remain preserved. No schema migration is required. Original unstructured records retain A's conservative response, byte-unchanged pure gate and false legacy `comparable` flag. New normalized results are a separate `recorded_price_comparison`, not a reinterpretation of legacy missing fields.

New UI price/tier entry uses text decimal strings, not JavaScript floating-point monetary calculations. Scalar and tier amounts are validated against the existing Numeric(18,4) storage capacity; excessive significant precision is rejected instead of silently rounded. Historical numeric API submissions/records cannot reconstruct lost lexical precision. A mismatch between the explicit original scalar price and stored scalar fails closed. An actual large-Decimal test exposed SQLite Numeric's binary storage limitation: the exact original string was preserved and the discrepancy blocked eligibility. That is **not evidence of PostgreSQL large-Decimal storage precision**.

For explicit same-unit pack-size-one offers, the result records original quote/version, selected inclusive tier, requested quantity/unit, exact unit price, merchandise total, identity factor `1`, `EXPLICIT_IDENTICAL_UNIT_PACK_ONE`, currency, freight/incoterm/exact delivery basis, lead days, `recorded-unit-price-identity-v1`, input fingerprint and Decimal rounding rule (total: 8 places, ROUND_HALF_UP; unit price unrounded). No currency or pack conversion is performed. Extra generic quoted line charges block eligibility; they are not assumed included or zero. Same-currency matching delivery/freight basis and two distinct eligible suppliers are required for complete-set unit-price ordering. Superseded history is retained but never reactivated when the latest quote is unusable. Ties share a rank. There is no best-supplier field, HUMAN selection or automatic Economics cost import.

Typed quote dates require an explicit timezone when supplied; missing expiry is accepted as unknown but cannot rank. Required pinned quantity and `target_unit` never come from the quote MOQ, current requirement version or another quote. Existing requirement/RFQ routes and ownership checks remain the authority. Older RFQs lacking a pinned unit need an explicit new requirement/local draft, not an interpretation of historical data.

### Normal seller path

1. From the selected Product/supplier context, confirm a requirement with explicit **Requested quantity unit** and prepare/select the exact local pricing draft. Preparing/recording never sends it.
2. In **Record supplier quotes**, enter the original price, MOQ and validity. Enable **Record explicit commercial terms** only when these are actually known.
3. Record unit, identity/pack size, FLAT or inclusive tier thresholds/prices, freight inclusion, quoted incoterm/delivery basis, lead time and original source/evidence reference. Unknown fields remain unknown. This version supports identical units and size 1 only; PACK or size >1 cannot be normalized.
4. **Record supplier quote** uses the existing owner-protected API. Exact same content reuses a stable idempotency key across refresh; the expected-version precondition is not new commercial content. Its original value remains in the immutable snapshot. Changed content requires a new version. Existing advisory-lock version allocation is preserved; stale new requests return 409, never a silent overwrite.
5. **Review quote comparability** displays the separate explicit recorded-price status and detailed normalization after clearly labelled legacy diagnostics. If the basis is complete, it exposes advisory recorded-unit-price order and ties, not landed-cost readiness, verified supplier status, HUMAN approval, connection or publishing authorization. Missing/incompatible/expired/FX cases explain what is unresolved.

Comparisons are invalidated after saves, Product/RFQ changes or delayed-response races using existing epochs. Tier arrays are copied into prepared requests. No previous RFQ's result may replace current context. Economics still uses its canonical explicit input/snapshot workflow; no scalar quote or tier price is silently imported.

### Actual execution results

| Check | Result | Scope / evidence |
| --- | --- | --- |
| Backend behavior | **17 PASS, 0 failures/errors** | `tmp/qa-vex014b-evidence/backend-1795047629815/report.json`; actual production Pydantic schemas, sourcing functions and sourcing ORM tables, in-memory SQLite with test-only PG UUID/JSONB and aware-date adapters, minimal identity ORM stand-ins |
| Preserved A source-contract suite | **39 PASS** | `tmp/qa-vex014-evidence/backend-1795047631554/report.json`; extracted actual routes/auth/read functions with synthetic sessions, distinct from executed SQL behavior |
| Focused Angular | **46 PASS / 5 files** | Sourcing/workspace/comparison/economics/scenarios plus new projection guard; subset of full suite |
| Full Angular | **568 PASS / 98 files** | 16 new tests (10 projection-guard and 6 entry/save/error tests) in addition to retained 552 |
| QA harness | **230 PASS** | 6 new B isolation/legacy-preservation/authority guards; original 52 baseline hash unchanged |
| Actual compiled Chrome | **22 groups PASS / 0 FAIL** | Desktop 1440×1000, mobile 390×844; actual production quote save/read/comparison functions via an owned loopback SQLite adapter. Authentication, identity fixtures and non-sourcing APIs are simulated |
| Accessibility | **10 axe scans, 0 violations; 2 textarea contrast incompletes retained** | Populated focused source textarea independently measured at both widths: `#122b33` on white, **14.798385782792908:1**, SC1.4.3 threshold4.5; strong 3px focus `#075462` on white **8.559089262681107:1**, scoped SC1.4.11. No rule suppression, blanket manual/WCAG or other text-state certification |
| Quality | PASS | Production build (initial427.40 kB); app TypeScript; lint0 errors/two existing campaign lifecycle warnings; API-config Ruff/Black across six changed Python files; strict mypy on two new modules with imported dependency diagnostics out of scope (`--follow-imports=silent`); compileall; changed frontend/QA format and `git diff --check` |

The browser's synthetic sign-in is **not real application authentication verification**. The test-only route adapter calls the real save/compare services and ORM; it is not the complete production dependency/middleware stack. Independent A route/source checks are reported separately. SQLite save/reload/new-session reads are actual in-memory ORM persistence while that backend process lives; URL restores Product/RFQ selection. Neither proves PostgreSQL durability or fresh-process reconstruction. Real PostgreSQL lifecycle, migrations, advisory-lock concurrency and canonical identity/auth integration were **NOT EXECUTED**: this package has no fresh lifecycle authorization. Existing dedicated QA infrastructure or historical approvals do not grant it.

Behavioral assertions cover original/evidence readback, correct100/500 tiers and1/49/50/99/100/101/499/500/501 boundaries, MOQ, exact Decimal totals/zero, flat/tier pricing, incompatible/missing units/conversions, freight/delivery/currency mismatch, missing lead/expiry, superseded/expired latest terms without fallback, ambiguous/duplicate/reversed tiers, reserved-key injection, malformed saved terms, timezone ambiguity, owner/RFQ checks, exact/historical replay, stale preconditions, stored-price drift and snapshot/fingerprint lineage. Sequential stale tests are **not concurrent PostgreSQL proof**.

Browser assertions use normal quote-entry controls, keyboard Enter/Space and Tab/Shift+Tab, named controls and focus, original/tier text strings, first/second supplier saves, tied price order, exact-content duplicate suppression, reload into new ORM session, exact Product/RFQ URL, incompatible revision, a genuine409 after a second synthetic editor saved a new version, expired latest revision, cross-currency rejection and separately injected409/503 recovery. Quotes remain explicitly synthetic/unverified. Both owned backends and HTTP fixture servers exit; post-cleanup backend endpoints are independently unreachable. No off-origin requests or page errors were recorded. Traces/screenshots and final report are linked in `vex-014-normalization-results.json`.

### Corrections found during this package

- Initial SQLite test compilation treated all-numeric UUIDs as numeric affinity: corrected the **test-only** PG UUID adapter to CHAR(32). Production PostgreSQL models were not altered.
- A new dynamic tier input's Angular `name` binding did not populate its native HTML name; added explicit native names and retested. No assertion was removed.
- The initial browser fixture used the wrong synthetic email; fixed the test fixture input, not authentication. A reload keyboard helper attempted focus while the canonical read button was disabled; it now waits for enablement before asserting focus.
- Mobile long conversion-basis text created contrast incompletes/overflow; local comparison wrapping removed those rendered issues. The remaining two source-textarea axe incompletes are retained, with the focused populated state measured separately. This does not close unrelated manual checks.
- Exact replay initially included the changed transport precondition in request identity; separated that precondition from commercial content while retaining original snapshot evidence. Old numeric snapshots also replay; genuinely changed commercial terms still conflict under the same key.
- Initial focused mypy with skipped imports erased Pydantic types. Final strict check follows dependency types, reports no new-module errors and does not claim repository-wide typing closure. Test-only formatting/static assertion failures were repaired without weakening business assertions.

### Safety, preservation and remaining work

The owner separately approved pausing only the normal reload-enabled API. A one-use helper verified exact PID family/executable/launch contract and creation times before stopping three captured Python processes. Preflight initially refused script execution policy and endpoint inventory ambiguity without stopping anything; execution used a process-scoped policy only, not machine settings. Windows network tools again reported inconsistent TCP state despite HTTP liveness, so ownership—not a claim that CLOSED meant unavailable—was required. After Python work, the original API contract was restored (root38196); direct no-proxy `/health/live` returned `alive`, and the captured restored Python family was independently observed. No frontend interruption, PostgreSQL/Docker command, permanent/golden SQL/fixture, marketplace/provider action, branch, commit or push. Ordinary restored API startup is not an independent audit of permanent database contents.

Earlier handoff files/fixture hashes remain unchanged, A's pure module is byte-identical (`4a6a0716a15354c6ca872a2967c7398eca2883116c5caae5d88cfbddda6446a0`), and the52 baseline hash is preserved. Historical source and failed test artifacts remain available. Selected-goal/trust-copy/logout/auth-boundary outcomes, real-session invalidation gap, original measured textarea passes/axe findings, WP7B speech/native zoom/manual gates, historical Ads502, PostgreSQL timestamp attribution and financial-history limits are not reclassified. Backup remains parked.

Still open for full VEX-014:

- Non-identity UOM/pack conversions with an explicit compatible factor/basis and retained originals.
- Cross-currency conversion with an authoritative explicit rate, date and source; this increment refuses all FX instead of fabricating it.
- Versioned linkage to canonical SupplierProduct/commercial-term/FX/delivery authorities and applicable staleness policy; current terms are explicit seller-entered claims, not verified supplier facts.
- Landed/tax/extra-charge normalization and any downstream Economics import under its existing authority. Current ordering is merchandise unit price only.
- Real PostgreSQL save/read/migration-head/precision, canonical sign-in/owner middleware, advisory-lock race tests, RFQ-revision races, immutable comparison snapshots and fresh-process reconstruction.
- Historical pre-storage numeric precision cannot be reconstructed. New text input rejects unsupported significant precision; no data is invented.

### Acceptance accounting (not blanket closure)

| Requested criterion | Current disposition |
| --- | --- |
| Preserve original quoted values/evidence | Implemented for accepted typed input, original JSON/evidence and immutable input snapshot; historical lost numeric precision remains unrecoverable |
| Record normalized values/basis/version | **PARTIAL**: emitted as a versioned read projection with exact input fingerprint; no durable normalized comparison snapshot is saved yet |
| Evaluate requested quantity/tier/MOQ | Implemented for explicit inclusive lower-bound tiers and pinned same-unit quantity |
| Explicit compatible unit conversion only | **PARTIAL**: identity factor1 only; non-identity/pack conversions refused, not implemented |
| Cross-currency explicit rate/date/source | **PARTIAL SAFETY GATE**: all cross-currency ordering refused; no supported FX normalization contract or calculation yet |
| Explain missing/ambiguous/expired/incompatible/legacy | Implemented within this declared representation; no inferred legacy basis |
| Rank only established basis | Implemented only for the complete same-currency, same-unit, pack-one, matching-delivery merchandise-price scope; not landed cost or best supplier |
| HUMAN authority | Preserved unchanged; price ordering is not selection, approval or execution |
| PostgreSQL/persistence/concurrency | **NOT VERIFIED**: no fresh lifecycle authorization; SQLite save/reload and sequential/second-editor tests do not close these gates |

**Next bounded proposal, not started:** separately authorize one guarded PostgreSQL replay of the current supported flow, real synthetic-owner sign-in, exact term/snapshot/INR readback and same-key/stale-version concurrent writes, followed by independent guarded cleanup. Then choose either one canonical commercial-term linkage or one explicit unit conversion; do not combine FX, landed cost, ranking and approval redesign. Stop after this package.

### Local reproduction

```powershell
# Repository root; local dependencies already installed. No PostgreSQL credentials needed.
& apps/api/.venv/Scripts/python.exe -I qa/vex014b_backend_check.py
& apps/api/.venv/Scripts/python.exe -I qa/vex014_backend_check.py
npm.cmd test --workspace apps/web
npm.cmd run qa:unit
npm.cmd run lint --workspace apps/web
npm.cmd run build --workspace apps/web -- --output-path ../../tmp/qa-vex014b-build
node.exe qa/vex014b-browser.mjs
```

The one-use normal-API pause helper is not a reusable authorization or database command. Do not run the global PostgreSQL integration launcher for this task without fresh applicable authorization.

### Subsequent C overlay — 19 November 2026

[Durable comparison implementation/evidence](vex-014-durable-comparison.md) / [structured results](vex-014-durable-results.json) supersede only B's statement that the comparison remains a read projection: explicit immutable Sourcing snapshot persistence is now implemented and verified on isolated SQLite, including fresh-process read-only reconstruction, with PostgreSQL migration/trigger/concurrency still NOT VERIFIED. All B arithmetic, conversion limits and historical execution counts above remain preserved. Full VEX-014 stays PARTIAL; no new PostgreSQL lifecycle was authorized or executed.
