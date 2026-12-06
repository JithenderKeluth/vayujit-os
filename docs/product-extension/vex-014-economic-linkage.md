# VEX-014-D — Exact recorded terms into canonical Economics inputs

20 November 2026. Pre-edit authority audit and plan. Earlier handoffs, selected-goal/trust/logout fixes and A/B/C integrity/replay evidence are preserved. No fresh PostgreSQL lifecycle is authorized; prior grants are consumed. Separate owner approval covers pausing/restoring only the normal development API for Python edits.

## Subsequent PostgreSQL evidence —20 November2026

Historical implementation/preparation statements below are preserved. A later explicit grant was consumed by exactly one guarded database81b7e44defd6cbaa: [replay report](vex-014-economic-postgres-replay.md), [results](vex-014-economic-postgres-replay.json). Desktop real-auth import, reload/fresh sign-in and stale/recompute/history assertions passed; the overall replay failed. Repeated context updates expose a unique audit-key defect; two QA adapter errors were corrected, the last only after cleanup. Mobile/concurrency/full independent SQL agreement remain NOT EXECUTED. Cleanup independently PASS, full VEX-014 PARTIAL. No production source or installation migration changed. Do not reuse the consumed grant; backup stays PARKED.

## Remaining criteria and package dependencies

| Prior criterion | Dependency | Planned disposition |
|---|---|---|
| N01 supported quote deletion | No public quote-deletion contract | No new deletion API; append-only quote edits/history remain supported |
| N02 keyboard UI logout | Existing app-shell/session flow + separately authorized real-auth replay | Separate logout package; not inferred from API logout |
| N03 existing installation migration | Backup/change authorization and tested migration chain | Separate pending deployment step; no business DB migration here |
| N04 live-provider certification | Official contracts, credentials and explicit execution authorization | Excluded; all research/providers remain disabled |
| N05 identity-to-commercial-term linkage | Exact recorded quote/version and comparison to canonical EconomicQuoteInput | This bounded increment; no fake SupplierProduct/verified term promotion |
| Non-identity pack/UOM | Explicit dimensional conversion representation and evidence | Later conversion package, not inferred |
| FX | Existing FX snapshots plus explicit source/rate/date and comparison policy | Later FX package; cross-currency remains blocked |
| SupplierProduct/SupplierCommercialTerm publication | Supplier offering/source identity and existing HUMAN-reviewed response promotion | Later exact mapping package; RFQ quote is not a SupplierProduct |
| Landed/extra-charge/Economics | Existing immutable EconomicInputSnapshot/calculator; exact linked base input first | Merchandise quote-input link now; freight/tax/fees remain separate UNKNOWN inputs |
| Historical precision | Original submitted evidence where retained | Cannot reconstruct lost values; no fabricated precision |

## Trace and root boundary

Quote entry `QuoteCreate.commercial_terms` -> `SupplierQuote` and immutable `SupplierQuoteVersion.snapshot` -> C `SourcingQuoteComparisonSnapshot` preserves originals, normalized tier/quantity basis and freshness. Selection remains explicit HUMAN SourcingDecision/approval, not advisory rank. Economics `EconomicQuoteInputCreate` has optional `supplier_quote_id`, independently entered amount/unit/MOQ/incoterm/lead time/validity and metadata. `economic_service.create_quote` checks only reference ownership: it does not bind supplied terms to the quote version, comparison, Product/quantity/supplier or source freshness. This is the first terms-authority loss. Economics snapshots preserve whatever was manually entered, not a guaranteed source linkage. Calculation later consumes the first available quote unless explicit PRODUCT_COST components take precedence, so refresh must not silently introduce multiple competing input rows.

Existing SupplierCommercialTerm is versioned per SupplierProduct. Supplier-response promotion and commercial reassessment already bind reviewed evidence to that authority. Reusing those models without their required supplier-offering/source/review evidence would invent identities or approvals. This package instead reuses canonical EconomicQuoteInput, its source quote FK, metadata and immutable EconomicInputSnapshot: no parallel term registry, auto-promotion or selection authority.

## Before-edit plan

1. Add a strict typed recorded-source request to the existing economic quote-entry API: exact saved comparison/quote/version, expected context version, explicit HUMAN acknowledgement, optional explicit replaced input and optional price override/reason. Server copies only a CURRENT eligible identity-unit same-currency merchandise basis. Enforce exact Product, pinned quantity/unit, supplier scope (direct or existing canonical supplier links), ownership/version and snapshot integrity. Preserve original terms/evidence and normalized calculation provenance in a server-controlled reserved metadata envelope. Reject forged envelopes and unrelated/missing/legacy source links; never select a default supplier/quote.
2. Reuse existing create/audit/idempotency mechanisms. Exact request replay returns the same historical row; conflicting key/context changes409. Lock context and RFQ consistently. No migration: existing fields/metadata are sufficient; installation migration151 remains a separate pending deployment step.
3. Seller price override is explicit ASSUMED with reason/value plus original source retained. Do not allow an override to hide missing or incompatible source terms. Other overrides remain existing manual/scenario authorities, not silently merged.
4. Read projection and newly frozen snapshots derive CURRENT/STALE/UNKNOWN source linkage without mutating historical input/snapshot bodies. Explicit supersedes linkage preserves old rows while ensuring refresh does not leave arbitrary first-price selection. Reject ambiguous inputs/explicit PRODUCT_COST precedence for this import; missing legacy quote-version links are actionable. Old immutable snapshots/calculations are historical and never rewritten.
5. Add a small reusable Economics input panel: exact comparison review, explicit quote selection, inspectable terms/evidence, acknowledgement, optional override/reason and explicit replaced input; server validation remains authoritative. Reopen persisted inputs/current linkage and explain refresh. No HUMAN commercial approval or supplier-selection record is auto-created.
6. Verify actual production services/ORM on the existing isolated synthetic SQLite adapter, including reload/history/stale/conflict/owner/override/supersession; label PostgreSQL/auth/lock evidence unexecuted without a fresh grant. Focused Angular and desktop/mobile keyboard/axe/browser checks use normal UI with offline authentication explicitly labelled. Preserve original A/B/C behavior and all historical/manual findings. Stop after this increment.

## Results

### Subsequent PostgreSQL verification preparation — 20 November 2026

[Prepared adapter, exact lifecycle/approval and assertion ledger](vex-014-economic-postgres-preparation.md) / [structured preparation results](vex-014-economic-postgres-preparation.json). Real-auth browser, read-only SQL and one-use guarded runtime adapters are now prepared; final Python→Node desktop/mobile launch passed with0 app/database requests. New QA21, all Node263, pure calculator5 cases, preserved D SQLite17/offline browser8 and affected Angular18 passed. **No fresh lifecycle grant exists: D PostgreSQL/auth/durability/concurrency and cleanup remain NOT EXECUTED.** Historical C and D results below are preserved, not reclassified. Installation migration remains separate; backup PARKED.

**Scoped increment IMPLEMENTED / OFFLINE BEHAVIOR VALIDATED. Full VEX-014 remains PARTIAL.** Structured results: [vex-014-economic-linkage-results.json](vex-014-economic-linkage-results.json). No PostgreSQL lifecycle, migration execution, real authentication or live-provider verification occurred in D. C's genuine persisted replay remains separate historical evidence; its grant is consumed.

### Implemented boundary

The existing Economics `POST /intelligence/sourcing-economics/quotes` now accepts `recorded_source` alongside the exact `supplier_quote_id`. It requires an owned saved comparison, exact quote/version, expected context version and explicit input-choice confirmation. The server reuses C's integrity/freshness and locked RFQ capture, verifies exact Product, quantity/unit/currency and direct supplier or existing canonical supplier link, and copies only the eligible recorded merchandise basis. Incomplete, expired, stale, wrong-scope or incompatible sources cannot be made eligible by a seller price override. Unsupported FX and pack/unit conversion remain blocked by the existing normalizer.

Existing EconomicQuoteInput metadata stores server-controlled `recorded_quote_link_v1`: exact comparison/integrity, quote/version/version-snapshot, RFQ/Product/supplier, frozen originals and evidence, normalized result/calculation version, context version and explicit supersession. Clients cannot submit that reserved envelope or mixed manually supplied source terms. An optional override preserves its exact value, nonblank reason and ASSUMED provenance alongside the original price. Zero is an explicit value, never an unknown default. No SupplierProduct, verified SupplierCommercialTerm, supplier selection, commercial approval, provider connection or external authorization is created.

The GET context projection distinguishes active inputs from `quote_history`. Legacy quote references without a pinned comparison/version are UNKNOWN and require explicit replacement. Current reads derive STALE after source/context changes, without rewriting stored originals or old immutable snapshots. A newly frozen snapshot is PARTIAL while linked-input review is required; the existing calculator retains the historical amount, reports stale inputs and cannot label that new result COMPLETE. Existing historical snapshots/calculations are not retroactively rewritten. Calculation breakdown retains exact quote/comparison/version lineage only for the recognized quote-input envelope, not arbitrary cost-component metadata. Arithmetic is unchanged.

Refresh is explicit: recompute/save a comparison in Sourcing, select its exact version and the one active input to replace, then record a new input. Multiple competing price inputs and existing explicit PRODUCT_COST precedence block import with an explanation; there is no first/latest/cheapest default. A replacement appends history rather than updating the old row. Existing idempotency/audit mechanisms are reused, with context/RFQ locks and a PostgreSQL action-key advisory lock. Same request/key replays the historical input; changed content/key conflicts and stale prepared context versions409. PostgreSQL locking behavior itself is NOT VERIFIED in D.

### Seller path and presentation

Normal route: `/intelligence/sourcing-economics?opportunity_id=<exact>&supplier_id=<exact>&economic_context_id=<exact>`. Under **Inputs and provenance**, choose **Load / refresh input linkage**, enter an exact saved comparison ID from Sourcing, **Review recorded source**, choose the exact eligible quote/version, optionally enter a price override and reason, explicitly choose an old input when refreshing, acknowledge input choice and **Record linked economic input**. Then freeze a new immutable snapshot before calculating. The child panel clears the parent's prepared snapshot/calculation after a successful input save. No new source history request is made automatically on page entry.

Original terms/evidence and overrides are inspectable in keyboard-focusable, bounded scroll regions. Manual comparison-ID transfer remains a usability limitation, not a claimed guided selection integration. Failed/missing/inaccessible IDs never substitute another Product or source. Transient saves preserve the action key for safe retry; conflicts require refresh/review. Freight, taxes, fees and other unknowns remain separate inputs, not zero. The prior Opportunity/Suppliers, Economics/Catalog and Catalog/draft logic was not rewritten; Economics only imports/renders this child and invalidates prepared results on change.

### Actual checks — 20 November 2026

| Check | Actual result / scope |
|---|---|
| D production-service/ORM behavior | **17 PASS**, isolated in-memory SQLite; identity stand-ins and PostgreSQL regex adapter explicitly declared. Final `tmp/qa-vex014d-evidence/backend-1795154380381/report.json` |
| Downstream calculator | Included in those17: actual pure source functions/constants, Decimal10.10010000, exact lineage, component-envelope rejection, stale PARTIAL and unchanged historical amount. Not a full runtime calculator-router integration |
| Preserved C/B/A | **19 / 17 / 39 PASS** respectively; actual SQLite C/B versus separately labelled A source-contract tests. Reports `tmp/qa-vex014c-evidence/backend-1795153744957/report.json`, `tmp/qa-vex014b-evidence/backend-1795153750185/report.json`, `tmp/qa-vex014-evidence/backend-1795153753811/report.json` |
| Angular | **596 PASS / 100 files** full suite; focused **18 PASS / 2 files** rerun after final UI/style changes (subset, not additive) |
| QA self-tests | **242 PASS**, no skipped/failed tests |
| Chrome157.0.8103.78 | **8 PASS / 0 FAIL**, four groups each at1440×1000 and390×844. Final `tmp/qa-vex014d-evidence/browser-1795154384525/report.json` |
| Keyboard/browser | Normal Angular entry, exact Product/canonical-supplier/context, Tab/Shift+Tab/Enter/Space, explicit override,503 same-key retry, immutable freeze, reload, source edit, visible stale state, explicit recompute/replacement, old snapshot equality, missing reference and no horizontal page overflow |
| Accessibility | **4 scoped axe scans;0 violations,0 incomplete** on the new panel. Screenshots and width-specific traces in the final browser folder. Does not close historical textarea/axe findings or manual speech/zoom/applicability gates |
| Build/TS/lint | Production build PASS (initial427.40kB; Economics lazy128.70kB), TypeScript PASS, lint0 errors plus2 pre-existing campaign lifecycle-interface warnings |
| Python quality | Ruff PASS; Black PASS using `apps/api/pyproject.toml`; compileall PASS. Strict mypy PASS on linkage/schema/service/calculator4 files. Including router reports42 pre-existing missing-return annotations; its unchanged signatures are not broadened into a typing refactor |
| Persistence/auth/concurrency | Browser reload reads actual service/SQLite rows in the same owned fixture process. Authentication and ambient APIs are simulated. No PostgreSQL, restart durability, real sessions or PostgreSQL concurrent-lock proof is claimed |

Failures retained: early D adapter attempts lacked its `add` helper, compared UUID to text, and omitted a calculator constant; corrected fixture/assertion failures are preserved in the attempt folders. Browser attempt `browser-1795153874026` failed because the existing dictionary JSON adapter emits numeric9.25 rather than fixed-width text9.25000000. Corrected assertion verifies the numeric value AND exact string9.25 in the original override envelope; Decimal precision is independently asserted in backend tests. No production encoder was changed. Both final desktop/mobile runs and all owned-resource cleanup passed. Initial CLI invocation outside the Angular workspace was invalid; executable commands below use the workspace. No failed attempt is represented as a PASS.

### Changed files

- Backend: new `apps/api/vayujit_api/intelligence/economic_quote_linkage.py`; existing `economic_schemas.py`, `economic_service.py`, `economic_router.py`, `economic_calculation_service.py`.
- Frontend: new `apps/web/src/app/intelligence/recorded-quote-input.component.ts` and `.spec.ts`; three integration lines in existing `sourcing-economics-workspace.component.ts`.
- QA: `qa/vex014d_backend_check.py`, `qa/vex014d-browser.mjs`, exact-process helper `qa/vex014d-api-pause.ps1`.
- Records: this report/results plus dated overlays in `backlog.json` and `roadmap.md`. No migration file or unrelated application module changed in D.

### Reproduction commands — no database lifecycle

```powershell
& .\apps\api\.venv\Scripts\python.exe -I qa\vex014d_backend_check.py
& .\apps\api\.venv\Scripts\python.exe -I qa\vex014c_backend_check.py
& .\apps\api\.venv\Scripts\python.exe -I qa\vex014b_backend_check.py
& .\apps\api\.venv\Scripts\python.exe -I qa\vex014_backend_check.py
& npm.cmd run test --workspace @vayujit/web
& npm.cmd run qa:unit
& npm.cmd exec --workspace @vayujit/web -- ng build --output-path ../../tmp/qa-vex014d-build
& node qa/vex014d-browser.mjs
& npm.cmd run lint --workspace @vayujit/web
& node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.app.json
& git diff --check
```

Use existing installed dependencies only. The adapters discard ambient business configuration, block application configuration imports and own only synthetic loopback SQLite/browser resources; all outbound browser origins are rejected. The one-use process helper records historical approved identities and **must not be rerun as a general application-control script**.

### Safety, preservation and remaining work

No PostgreSQL/database lifecycle, migration execution, permanent/golden data operation, Docker change, provider call, branch, commit or push occurred. API pause evidence is retained at `tmp/qa-vex014d-evidence/api-pause-state.json`; original root49232 family3 restored as49164. A final provenance correction briefly re-paused only that exact restored family with independent state `api-final-source-pause-state.json`; the first guard refused before any process change, a subsequent exact-identity check passed. Final restored root26736 independently returned200/alive at `/health/live`. Restoration is liveness, not a permanent-data preservation audit. Original source and development frontend were not otherwise controlled. Both final browser fixture backends/servers exited, endpoints absent and browser closed; no database cleanup was necessary.

Original52 audit `items` SHA256 remains `73cf8755f1df7e54f977b9e7af485d11808104554310c902623d56d91b0a1909`; A gate SHA256 `4a6a0716a15354c6ca872a2967c7398eca2883116c5caae5d88cfbddda6446a0`. Opportunity, Catalog and shared fixture hashes match C. Economics' targeted child insertion changes its hash, not the completed Catalog link/access behavior. Historical handoff, selected-goal, trust-copy, logout and measured contrast evidence is preserved, not claimed rerun end-to-end here.

**Next bounded dependency:** a separately authorized one-database D integration replay, not started. Reuse attested `vayujit-qa-postgres`55432 / QA role, signed lifecycle/token/marker/OID guards and Alembic head151 checks. One synthetic owner/Product/opportunity/supplier/RFQ/quotes/comparison/EconomicContext; real-auth entry, exact import/override, snapshot/reload/fresh-login; source edit→STALE/PARTIAL; explicit recompute/replacement, frozen old comparison/input/snapshot; sequential and concurrent same-key/changed-key/context/quote races with coherent result or409; independent fresh-process read-only PostgreSQL agreement on exact IDs, money, source version, envelope, audit and active/history; explicit HUMAN non-approval assertions. Close only owned browser/API/pools, guardedly delete, independently prove absence/zero sessions/listeners. On cleanup blockage STOP before recovery or another lifecycle. No current grant covers this. Estimate0.5–1.5 engineering days, MEDIUM confidence, after authorization.

Still open individually: PostgreSQL D durability/concurrency/auth proof; canonical SupplierProduct/SupplierCommercialTerm publication via actual reviewed evidence; non-identity units/packs; authoritative FX; freight/tax/fees and landed/extra-charge integration; larger Sourcing-selection→Economics guided handoff; unsupported quote deletion; mobile UI real-session invalidation; lost historical precision. Existing installation migration151 is a **separate pending deployment approval**, even though D needs no new migration. Do not exercise comparison storage against the business installation until that deployment prerequisite is legitimately satisfied. Historical Ads502, PostgreSQL timestamp attribution, financial-history limitations, original axe/manual findings and PARKED PC-first backup remain unchanged. Stop after D; no application/release certification upgrade.
