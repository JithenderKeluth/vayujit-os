# VEX-051-A1 — Login control boundary

## Reconciliation and selection — recorded before application editing

The original 52-candidate `items` ledger remains the audit baseline, not a mutable current-status list. VEX-003/050's selected-goal fix has subsequent scoped real-authentication/PostgreSQL proof and guarded cleanup. Trust copy is resolved at offline presentation scope. Mobile logout is implemented/verified offline; its exact new-UI real server-session invalidation remains **NOT VERIFIED**. Historical reports and acceptance strings must remain intact. Current outcomes will be appended as dated overlays, not silently substituted for baseline dispositions.

| Candidate | Seller impact / integrity / dependency assessment | Decision |
| --- | --- | --- |
| VEX-051, auth boundary subset A1 | Baseline scores [5,5,5,4]; confirmed essential-control boundary affects every first login, including low-vision sellers. Existing isolated auth styling and measurement helpers; no domain/API expansion needed. Broader speech/zoom checks remain separate | **Selected: highest-priority directly reproducible release blocker**, bounded to enabled auth input boundaries |
| VEX-014, legacy quote comparison | [5,3,5,4]; same-currency false comparability can mislead financial decisions. Requires explicit legacy-to-canonical field mapping, version/validity treatment and safe backend execution context; must not guess pack/tier/freight terms. Not currently a price-ranking UI: its normal Sourcing screen directs sellers to canonical economics and never picks a winner | Next distinct integrity package; remains DEFECT, not repaired by this accessibility package |
| VEX-019/023, economics/catalog prerequisites | [5,5,5,4] / [5,5,4,4]; three handoffs and one INR editor recovery already demonstrated. Need a newly reproduced blocker before extending working business workflows | Targeted remaining evidence after release blocker; no speculative editor changes |
| VEX-035, order exceptions | [5,4,5,4]; important stock/order recovery; physical/event scope and applicable permitted recovery still require clarification | Larger dependency surface; not selected |
| Mobile logout integration / goal constraints | New UI real invalidation and unverified full persisted constraint acceptance need an applicable fresh isolated lifecycle grant | No new database grant; cannot be closed by offline data or repeated historical evidence |

This ordering treats a confirmed entry-point accessibility release blocker ahead of unexecuted completeness proposals; it does not reduce the quote defect's high integrity priority. The active non-QA API auto-reloads Python source; editing its backend could run startup against the normal installation. No process pause or production-state change is included here. Backend source is read only in this package.

## Quote-comparability contract assessment (read-only)

Normal endpoints are `GET /api/v1/intelligence/sourcing/rfqs/{rfq_id}/compare` and its alias `/quotes/compare/{rfq_id}`, both delegating to `sourcing_service.compare_quotes`. That function currently orders owner/RFQ-filtered quotes by supplier/version and sets `comparable` from the number of distinct currencies alone, including empty/single-row sets. `QuoteCreate`/`SupplierQuote` hold currency, unit price, MOQ, dates, version, payload and evidence refs. Generic payload/lines are not a documented normalized unit contract. The normal `/intelligence/sourcing` UI records price/MOQ/expiry, displays versions/unverified evidence and routes comparisons to Economics; it does not call this legacy compare endpoint or rank offers. This is a source-confirmed backend defect, not a newly claimed persisted UI ranking reproduction.

| Dimension | Existing legacy contract | Required treatment before ranking / smallest safe next action |
| --- | --- | --- |
| Quantity tiers | Requirement target quantity exists in versioned payload; quote has no explicit typed tier range or applicable order quantity | Unknown tier applicability must remain explicit. Do not use MOQ as the purchased quantity or invent tier keys |
| Unit / pack size | Scalar “unit price” has no canonical unit/pack fields in the legacy quote schema; arbitrary payload cannot establish equivalence | Missing basis = unconfirmed, differing supported bases = not directly comparable; no assumed “each” or pack conversion |
| Currency | Typed code, numeric price; current comparator checks currency only | Same currency is necessary, not sufficient. Different/unknown currencies cannot produce direct favorable deltas without existing canonical conversion |
| MOQ | Positive integer on quote; target quantity separate; unit basis absent | Preserve quote MOQ and target separately; unknown units prevent claiming MOQ/quantity eligibility |
| Freight basis | Optional generic quote lines and payload; no typed inclusion/delivery/incoterm contract in legacy compare | Unknown freight cannot become zero/free/included. Map supported evidenced basis only, retain original references |
| Lead time | No typed field on legacy quote; cannot derive it from quote date/validity | Explicit UNKNOWN until supported supplier term/evidence mapping, never manufacture delivery days |
| Quote validity/version | `quote_date`, nullable `valid_until`, supplier/version and immutable version snapshot exist; legacy comparator retains all versions without filtering expiry | Show unknown/expired/superseded terms distinctly; do not rank stale terms as current or discard audit history silently |

Reuse, not duplicate, `supplier_comparison_service`: `_product_comparability` inspects product signatures including pack/unit specifications; `_scenario_scope` and `_metric_comparisons` expose quantity, currency/unit, calculation version, freight/tax/duty scope and missing values. Canonical snapshots/fingerprints/owner checks and HUMAN shortlist/decision authorities already exist. A follow-up needs a bounded supported mapping or explicitly non-comparable legacy response, no new calculation/ranking engine. No quote monetary values, provenance, models, APIs or ranking logic are changed here.

## Selected finding and short plan

Stable child ID **VEX-051-A1-AUTH-BOUNDARY**, parent VEX-051 (original DEFECT retained). Normal entry `/login` → empty enabled Email/Password fields. Existing global border token `--vj-color-border-strong: #9bb9bd` on white is about 2.09:1. Auth's local focus token already uses `--vj-color-brand-strong`; do not replace it or the global navigation theme.

Scoped acceptance:

- Rendered essential enabled auth input boundary >=3:1 against its actual adjoining background at normal, hover, keyboard-focus, typed/password-show and rejected-login states; preserve existing >=3:1 authored focus outline and visible keyboard focus.
- Use an existing theme token locally; no global input/theme/authentication/rate-limit/owner/HUMAN logic changes. Preserve missing-input/invalid-submit guards, password toggle, safe error and duplicate/delayed login protection, exact selected-goal return URL and mobile fit.
- Actual compiled Angular at `/login` on desktop/mobile Chrome and Edge where available, with offline synthetic auth/API clearly labelled. Unmodified axe; retain incompletes/manual speech/native zoom limits. No database/provider operations.

Plan before edits: (1) reproduce the boundary from the retained preceding production build using the normal login entry and existing contrast math; (2) add exactly one auth-local input border-color declaration reusing the existing muted-ink token if rendered measurements pass; (3) add Angular and offline browser states/error/concurrency/keyboard tests; (4) adapt historical style fingerprint tests to strip **only** the exact new authorized declaration, keeping the historical baseline hash and separate regression for that declaration; (5) run affected/full checks and append traceable status overlays/report results. Stop after this one application correction. Original VEX-051's broad manual accessibility acceptance remains incomplete.

## Execution

**SCOPED AUTH BOUNDARY RESOLVED OFFLINE / PARENT ACCESSIBILITY INCOMPLETE.** The pre-edit priority review/plan above led to one application change, not a quote implementation or broad redesign.

### Exact correction and root cause

The auth input's only essential empty-field identification cue was the inherited 1px global `--vj-color-border-strong` boundary. The rendered value was `rgb(155,185,189)` on white, **2.0857912059:1**. Both enabled empty fields reproduced this through normal `/login` in Chrome and Edge at desktop/mobile widths before the application edit.

Added exactly one declaration to the existing auth-component `input` rule:

```css
border-color: var(--vj-color-muted);
```

No new color/theme was created. Normal, hovered, keyboard-focused, typed/shown-password and rejected-login borders now render `rgb(80,107,116)` on verified white inside and outside backgrounds: **5.6812593604:1**. The existing authored `#075462` focus outline remains **8.5590892627:1** (3px, same geometry). Measurements use the existing shared WCAG sRGB relative-luminance/compositing helper, with real computed ancestor backgrounds, visibility, opacity, disabled-state and occlusion checks. Missing/unresolvable measurement inputs fail rather than being assumed white. The criterion here is scoped **SC 1.4.11**, not a claim of complete focus/WCAG conformance.

The shared `/setup` owner form uses this same component, so its Full name, Email, Password and Confirm password fields were also measured empty and focused. Only an in-memory fixture's owner-exists state changed; no owner-creation POST, database setup or real owner was created. Default reachable light auth surfaces were tested. No dark-theme, forced-colors, native zoom, Narrator or whole-application certification is inferred.

### Actual final tests

| Check | Actual result |
| --- | --- |
| Before-edit login reproduction | **4 PASS** reproduction groups / 8 measurements, Chrome + Edge, 1440x1000 / 390x844; confirmed original <3:1 condition |
| Initial focused Angular auth/logout/trust | **79 PASS**, 6 files, including 7 new tests; later shared-setup test is included in final full suite |
| Final focused Angular auth/logout/trust | **80 PASS**, 6 files, including all 8 new tests; zero failures/skips |
| Final full Angular | **537 PASS**, 96 files, zero failures/skips; includes **8 new** auth-boundary tests and existing selected-goal, handoff, trust-copy, logout and auth guards |
| Node QA | **218 PASS**, zero failures/skips; includes **4 new** source-preservation/safety/baseline tests |
| Final actual-browser regression | **20 PASS**, zero failures/blocked: 5 groups per browser/viewport, **64 rendered measurements** |
| Browsers | Chrome **157.0.8103.78**, Edge **157.0.4341.60**; both 1440x1000 and 390x844 (mobile/touch emulation) |
| Unmodified axe | **12 scans, 0 violations, 0 incomplete** in affected login/error/shared-setup panels; no rules disabled or difficult nodes removed |
| Missing/error/concurrency | Blank/invalid fields send no login request; simulated 401 remains rejected with safe error/no shell; Angular also covers 503/network failure. Delayed duplicate submit sends exactly one request; no early owner/redirect, then exact older-goal return while newer goal exists |
| Keyboard/mobile | Tab/Shift+Tab, Enter/Space, password show/hide, visible focus, rendered fit/no horizontal overflow; shared setup empty-submit blocked |
| Production build | PASS, **426.95 kB** initial bundle; no budget warning emitted |
| Full lint | PASS, 0 errors / 2 existing campaign lifecycle-interface warnings |
| Changed TypeScript lint | PASS, 0 errors/warnings |
| TypeScript app noEmit / changed-file Prettier / Node syntax / JSON / diff | PASS; legacy historical QA files retain their existing formatting, with syntax and full QA tests checked |
| New database / real server authentication or invalidation | **NOT EXECUTED**, no applicable fresh lifecycle grant and none used |

No application test failed or threshold was reduced in this package. The original four groups intentionally assert that the pre-change boundary fails; those are defect-reproduction passes, not original accessibility passes. The first after run passed 16 login groups, then the affected shared setup route was added and the accepted final run passed 20. All evidence is preserved separately from generated build output.

Authentication, persistence and server outcomes in these browser runs are **SIMULATED**. Actual Angular rendering, routing, focus, native controls and HTTP client behavior are exercised; a fixture 401/200 is not real server-session certification. No prices/fees/costs were supplied, calculated, ranked or converted. Quote UNKNOWN values/provenance and all consequential HUMAN authorities remain untouched.

### Evidence, cleanup and preservation

- Before edit: `tmp/qa-auth-boundary-evidence/before-1795023880067/report.json`, four `*-before.png` and traces. Retained previous production bundle `tmp/qa-mobile-logout-build/browser`, not a reset/rebuild from new code.
- Initial after: `tmp/qa-auth-boundary-evidence/after-1795024137768/report.json` (16 PASS / 32 measurements / 8 scans).
- Accepted final: `tmp/qa-auth-boundary-evidence/after-1795024361610/report.json` (20 PASS / 64 measurements / 12 scans), four `*-trace.zip` and per-browser/width `*-focus.png`, `*-rejected.png`, `*-setup.png`.
- Before/after mobile login screenshots were visually inspected: input boundaries and the preserved focus ring are visible; the error is useful and contained. This does not substitute for actual screen-reader/zoom observation.
- Final report confirms all four owned loopback servers stopped, both owned browsers closed, zero external-origin attempts/page exceptions, no goal/business writes. No Docker, normal development process, permanent/golden database or protected secret configuration was changed. Active development API inspection was read-only and sanitized (no command arguments/credentials reported).
- Original baseline `items` canonical JSON SHA256 remains `73cf8755f1df7e54f977b9e7af485d11808104554310c902623d56d91b0a1909`, all 52 entries/acceptance/statuses unchanged (7 verified / 36 partial / 4 defect / 2 missing / 3 deferred). `status_overlays` carries dated outcomes instead of changing that baseline.
- Prior handoff source hashes still match `first-package.md`: Opportunity `DE5CC6E284585D45207FE0CF3DA553B31C2FB5F710535B11D420C8396E2327BE`, Economics `BE592460B542D09DB1F16134054ECAFBF623F4855DE6B5A2AD11D48F8269370D`, Catalog `E215D20AAC14A450418CE3CB68D7D595B86C46B8AB7A1C6A6D2485476FEAEBF0`.
- AuthService remains `DE4B37789252CD8FFD0319DCCF2A3F4BC7B29A7A02914CC4F3D7EC36F9F2691B`; app-shell TS `3DA7D4E49B508FE751AFFB72612A308E4049C166FC2954D108701A0F96FA2414` and HTML `685527DD68F676096D4AF73FB7264ED58C70C90D428243D44E7D6B325E90D8B1`, shared trust helper `2152FBC6667C1C30D7B137E4EB7AF1BD618760D2BBDED8EEBE44CF6C2AFA1341` and global styles `2AC5F889E94DC44A5F08469D7A7E7067352DE5D0B2C3AE16AA5BF4727E0019D2` are unchanged in this package.

### Changed files

- Application: `apps/web/src/app/auth/auth-page.component.ts` — **one CSS declaration only**; no authentication logic change.
- Tests: new `apps/web/src/app/auth/auth-boundary.spec.ts`, `qa/auth-boundary-offline.mjs`, `qa/unit/auth-boundary.test.mjs`; narrowly updated `qa/unit/wp7br4.test.mjs` and `qa/unit/wp7br5.test.mjs` so historical hashes ignore **only this exact separately authorized border line**, with a new regression proving the complete rest of the auth file still matches its prior fingerprint. Historical preflight/gate evidence is not edited. No broad hash exemption or rule suppression.
- Records: `backlog.json`, `roadmap.md`, this report and `auth-boundary-results.json`.

### Commands

From repository root, Windows PowerShell with existing dependencies:

```powershell
node.exe qa/auth-boundary-offline.mjs before # retained OLD bundle only; do not rebuild it from final code
npm.cmd run test --workspace @vayujit/web -- --include='**/auth*.spec.ts' --include='**/mobile-logout.spec.ts' --include='**/research-trust-presentation.spec.ts'
npm.cmd run test --workspace @vayujit/web
npm.cmd run qa:unit
npm.cmd run build --workspace @vayujit/web -- --output-path C:/Users/jithe/Documents/vayujit-os/tmp/qa-auth-boundary-build
node.exe qa/auth-boundary-offline.mjs after
npm.cmd run lint --workspace @vayujit/web
node.exe node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.app.json
node.exe --check qa/auth-boundary-offline.mjs
git diff --check
```

### Remaining gaps and next package

The exact old empty-field defect has a subsequent **offline rendered correction**, linked by its stable historical alias. VEX-051's broad acceptance and WP7B Gate B remain **INCOMPLETE / NOT PASSED**: speech, native zoom/manual applicability and untested environments are not waived. Historical R5 failure/gate records remain immutable evidence of what occurred then. The two Catalog textarea passes, original axe uncertainty, Ads 502, PostgreSQL timestamp attribution, financial-history limitations and parked backup certification carry forward.

The selected-goal scoped authenticated/PostgreSQL proof and cleanup remain historical PASS. Trust-copy remains offline presentation verified. Mobile logout remains **IMPLEMENTED_OFFLINE / REAL_SESSION_INVALIDATION_NOT_VERIFIED**; its earlier API-only or new synthetic checks do not certify new-UI real invalidation.

**Proposed next bounded package: VEX-014.** First freeze the supported legacy quote basis mapping against canonical comparison, then explicitly return missing/incompatible/expired/superseded states before any direct comparison/ranking. Retain order/quote/version/evidence identity, deterministic Decimal provenance and no favorable conversion/defaults; empty/unknown RFQ/owner cases must not become comparable. Build non-database tests for same/different/missing currency, units/pack, quantity tier/MOQ, freight basis, lead time, validity and concurrent version/replay changes. Use existing canonical comparator/fingerprints rather than a second ranking engine. A safe backend-edit context is needed because normal API auto-reload is active; any persisted API/owner/concurrency replay needs applicable **fresh** isolated QA authorization. No quote fix or new lifecycle is started by this recommendation.

**Stop after A1.** No branches, commits, pushes, live providers or permanent/golden changes; no production readiness/application certification upgrade.
