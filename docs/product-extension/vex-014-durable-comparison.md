# VEX-014-C — Durable recorded-price comparisons

**Latest20 November overlay:** [PostgreSQL retry report](vex-014-durable-postgres-retry.md) / [structured results](vex-014-durable-postgres-retry.json): bounded real-authenticated PostgreSQL/browser replay PASS,14 browser groups, exact independent snapshot-body agreement and cleanup verified. The19 November incomplete run below is preserved history; current durable-comparison scope passes, full VEX-014 remains PARTIAL. No existing-installation migration or provider certification is implied.

Latest dated execution overlay: [Authorized PostgreSQL replay](vex-014-durable-postgres-replay.md) / [structured results](vex-014-durable-postgres-replay.json). One disposable lifecycle reached head/readback and completed API prefix assertions, then failed before browser checks. Chrome discovery was subsequently reproduced/fixed in launch-only tests. Guarded deletion and independent database/process/listener absence PASS. Full persisted replay remains INCOMPLETE; no second lifecycle under the consumed grant. Source-only/NOT EXECUTED text below is retained historical evidence, not the current lifecycle count. Existing installation migration remains pending separate authorization.

19 November 2026 (Asia/Calcutta). Pre-edit plan. Preserve A/B normalization, the original52 baseline, existing handoffs, HUMAN approvals and parked backup. No current PostgreSQL lifecycle authorization exists. The owner separately approved a temporary exact development-API pause/restore, not migration execution.

## Audit and smallest coherent design

The normal Sourcing quote/version/requirement authorities already preserve input evidence and allocate quote versions with PostgreSQL transaction locks. B produces a read projection only. `SupplierComparisonSnapshot` has immutable ORM events, fingerprints and audit events, but requires canonical opportunity assessments/reassessments and shortlist links. Coercing an RFQ/legacy quote into those required identities would invent authority. `SourcingScoreEvaluation`, scenarios, decisions and approvals have different purposes; none is a generic saved quote comparison.

Reuse existing conventions with one narrow `SourcingQuoteComparisonSnapshot` table and Alembic migration after current head `20261207_0150`. Store a JSONB envelope of exact original inputs and evaluated A/B results. Owner FK remains authoritative; product/RFQ/requirement/quote references are retained values, not cascading dependency FKs, so deletion cannot erase history. ORM update/delete rejection and a PostgreSQL immutable-row trigger protect snapshots. Normal audit `record_event` records one creation/recomputation in the same transaction. No ranking/calculation/selection engine is added.

### Before-edit plan

1. Add a stable evaluation fingerprint to the existing comparison response (exclude only volatile evaluation timestamp). Keep A/B decisions/calculation and unsupported FX/units unchanged.
2. Persist snapshot ID, owner, exact Product, RFQ/version, requirement/version, snapshot sequence, source inputs, original quote IDs/versions/evidence/lines, requested quantity/unit, normalized output/reasons/calculation version/evaluation timestamp, ordering/ties and optional `recompute_of`. Required optimistic request fingerprint and exact product/RFQ version reject changed previews. Exact-key replays return the same historical record; conflicting reuse409. Explicit recomputes use a new key and preserve old records.
3. Serialize saves with the same RFQ row locked by quote creation; retain existing quote-key/version advisory locks and add snapshot-key serialization/unique constraints. Lock relevant current dependency rows while capturing. Product/requirement ownership, RFQ supplier membership and quote identities must be exact. No raw quote or snapshot from another owner may be substituted.
4. Expose POST/list/read through normal authenticated Sourcing APIs. Historical GET is snapshot-owner scoped even when a dependency is deleted. Compare fresh captured dependency fingerprints and decision signatures (including expiry/calculation changes), separately returning CURRENT, STALE or UNKNOWN plus explicit reasons. Never overwrite the saved body to display a current result. Inaccessible/deleted Product/RFQ prevents recompute, not historical read.
5. Extend the existing comparison panel with save/history/open controls, visible frozen timestamp/product/quote evidence and stale/recompute guidance. Recompute requires fresh review then explicit save. Bind delayed requests to Product/RFQ epochs; same pending action reuses its idempotency key. No automatic approval, cost import, supplier contact, publishing or provider mode change.
6. Execute actual schema/service/ORM behavior using the existing isolated SQLite adapter (and owned file-based SQLite where restart/concurrency tests require it), with minimal identity/test-only type adapters labelled. Test immutable history, stale/deleted dependencies, replay, optimistic conflicts, empty/legacy/incompatible sets, tiers/ties, audit and two simultaneous saves/updates at SQLite scope. Run actual Angular/browser keyboard/mobile/axe regressions. These are not PostgreSQL or real-auth proof.
7. Prepare an exact fresh PostgreSQL replay using existing attestation, signed lifecycle/owner/token/marker guards and Alembic. Do not provision/start/migrate/drop any PostgreSQL database under historical grants. Report the missing fresh authorization and all unexecuted PostgreSQL trigger/locking/reconstruction gates.

## Applicable acceptance

Saved payloads must be immutable and contain all required lineage, even for BLOCKED/empty/legacy cases. Changed/deleted dependencies or time-sensitive validity may change a *freshness annotation*, never the stored result. A fresh preview is mandatory for an explicit recompute; original result/version/audit remain. Advisory unit-price order/ties never imply supplier selection, landed-cost readiness, HUMAN approval, provider authorization or execution.

## Actual implementation and validation

**Scoped increment IMPLEMENTED / OFFLINE BEHAVIOR VALIDATED. Full VEX-014 remains PARTIAL. PostgreSQL durability, trigger enforcement, real authentication and PostgreSQL concurrency are NOT VERIFIED.** The pre-edit plan above is retained; the following is the dated implementation overlay, not a retrospective claim that the plan itself was execution evidence.

### Implemented authority and seller behavior

- New owner-scoped `SourcingQuoteComparisonSnapshot` retains exact Product/RFQ, pinned requirement/version, selected suppliers, original quote-version snapshots/evidence, normalized A/B results, requested quantity/unit, reasons, calculation version, evaluation time, advisory order/ties and optional parent ID. No new calculator, commercial approval or SupplierProduct link is invented.
- Save checks exact reviewed fingerprint, Product and RFQ version; serializes RFQ/snapshot-key operations, uses unique constraints and existing transactional audit. Identical replay returns the same record; conflicting reuse returns409. Eligible current quotes must have consistent original version evidence; missing/inconsistent history returns a specific repair instruction, not a guessed original. Legacy/empty blocked results may be saved with explicit gaps.
- Frozen body and separately calculated freshness are returned on read. Changed/deleted/inaccessible dependencies, validity or calculation changes mark history stale. Explicit recompute loads a new preview, requires review and a new save, and preserves the original. A saved read never chooses another Product, quote or latest snapshot. Product/RFQ scope changes discard delayed browser responses.
- Sourcing has save, exact-ID/history-open, refresh-freshness and explicit recompute controls. Frozen original evidence and dependency lineage are available in labelled keyboard-scrollable disclosures. Prices remain advisory merchandise-unit prices, not landed costs, best supplier, selection, HUMAN approval, provider connection or execution authorization.
- Reload restores Product/RFQ **from URL context**. The seller explicitly reopens the exact saved ID from history; the returned frozen fields are read from storage. There is no claim that URL selection or simulated sign-in is database persistence.
- ORM mutation rejection plus proposed PostgreSQL UPDATE/DELETE trigger protect immutable history. Payload digest detects accidental changes but is not authentication/HMAC or protection against a privileged database administrator. Downgrade locks the table and refuses to destroy nonempty history.

### Changed files in this package

Backend: new `sourcing_comparison_models.py`, `sourcing_comparison_service.py` and `20261208_0151_sourcing_quote_comparisons.py`; bounded additions to `recorded_quote_normalization.py`, `sourcing_service.py`, `sourcing_schemas.py`, `sourcing_router.py`. The A pure legacy gate is unchanged.

Frontend: new `saved-quote-comparison.ts` / `.spec.ts`; bounded additions to `legacy-quote-comparison.ts`, `recorded-price-comparison.ts`, `intelligence.service.ts`, `sourcing-workspace.component.ts`. Existing prior handoff/selected-goal/trust/logout source changes are retained.

QA: new `qa/vex014c_backend_check.py`, `qa/vex014c-browser.mjs`, `qa/unit/vex014c.test.mjs`, `qa/vex014c-api-pause.ps1`, `qa/vex014c-pg-probe.mjs`, `apps/api/tests/test_vex014_durable_postgres.py`; optional owned-file engine support in the existing B adapter. Narrow VEX014C-only preparation branches in `qa/fixture_server.py` and `apps/api/tests/conftest.py` preserve other phase behavior. Documentation adds this report/results and dated backlog/roadmap overlays, without rewriting the original52 acceptance records.

### Executed evidence

| Check | Actual result | Scope / evidence |
|---|---|---|
| C backend behavioral tests | 19 PASS, 0 failures/errors | `tmp/qa-vex014c-evidence/backend-1795051514116/report.json`; actual production services, ORM and audit, isolated SQLite memory/owned-file adapters |
| B normalization behavioral regression | 17 PASS | `tmp/qa-vex014b-evidence/backend-1795051519200/report.json`; actual SQLite behavior, identity stand-ins |
| Preserved A source-contract suite | 39 PASS | `tmp/qa-vex014-evidence/backend-1795051521933/report.json`; extracted original functions/route/auth/pure economics, not middleware/SQL proof |
| Full Angular | 587 PASS, 99 files | `npm.cmd run test --workspace @vayujit/web`; includes the new19 saved-comparison cases and all earlier tests |
| Focused Angular subset | 52 PASS, 4 matched files | Saved comparison, Sourcing workspace, legacy comparison and recorded-price comparison; subset of587, not additional independent tests |
| Node QA | 238 PASS | `npm.cmd run qa:unit`; includes8 C source/safety guards, not PG behavior |
| Real Chrome desktop/mobile | 32 PASS, 0 FAIL | Chrome157.0.8103.78, widths1440/390; `tmp/qa-vex014c-evidence/browser-1795051415258/report.json`; actual Angular to production service/ORM/audit in SQLite; authentication and non-Sourcing API responses simulated |
| Scoped axe | 14 scans, 0 violations, 2 incomplete occurrences | Original source-textarea contrast incompletes retained, not suppressed. Populated focused text measured14.7984:1 and authored focus8.5591:1 at both widths; not whole manual/WCAG certification |
| Python quality | PASS | Repository-root Ruff with explicit API config12 files; Black12; compileall12; strict mypy on2 new production snapshot files only |
| Frontend quality/build | PASS with2 historical campaign lint warnings | TypeScript, lint0 errors; production initial427.40kB, Sourcing lazy74.56kB. No warning waiver or threshold reduction |
| Migration validation | OFFLINE PASS only | Alembic graph single new head `20261208_0151`, emitted PostgreSQL DDL/trigger and nonempty-downgrade refusal exercised inside the19 tests; no online migration or PG trigger run |
| Final documentation/source hygiene | PASS | JSON parse, original52 hash, both new JS parser checks and `git diff --check`;12 targeted Node safety/baseline checks passed after documentation updates (subset of238). Git's existing LF-to-CRLF notices are not whitespace errors |

Behavioral cases include empty/legacy/incompatible/expired inputs;99/100/499/500/501 tier boundaries; ties; original large Decimal text and evidence; exact replay/one audit; stale optimistic requests; deleted Product/RFQ/quote; changed supplier membership and source-version evidence; owner-scoped rejection; ORM mutation rejection; tamper detection; simultaneous SQLite saves and quote-update race. An owned-file SQLite child independently reopened an exact snapshot in a fresh **read-only process**, preserving its digest. This is actual SQLite reconstruction, not PostgreSQL durability or lock certification.

Browser replay covered keyboard entry/save/history/reopen/recompute, reload, exact Product/RFQ/snapshot identity, named focusable frozen evidence, stale quote editor409, save503 recovery retaining the same idempotency action, and missing snapshot without replacement. Screenshots/traces: `1440-saved.png`, `390-saved.png`, `1440-trace.zip`, `390-trace.zip` in the browser directory above. Each owned backend/server/browser closed and independent backend endpoint absence was recorded. One initial browser run exposed omitted visible NO_QUOTES status in the frozen empty card; that display was corrected and the original assertion passed in the final replay.

Reproducible offline commands (repository root; no PostgreSQL lifecycle):

```powershell
& .\apps\api\.venv\Scripts\python.exe -I qa\vex014c_backend_check.py
& .\apps\api\.venv\Scripts\python.exe -I qa\vex014b_backend_check.py
& .\apps\api\.venv\Scripts\python.exe -I qa\vex014_backend_check.py
& npm.cmd run test --workspace @vayujit/web
& npm.cmd run qa:unit
& npm.cmd exec --workspace @vayujit/web -- ng build --output-path ../../tmp/qa-vex014c-build
& node qa/vex014c-browser.mjs
& npm.cmd run lint --workspace @vayujit/web
& node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.app.json
& npm.cmd run build --workspace @vayujit/web
& git diff --check
```

The browser harness requires the installed Chrome and existing Playwright dependency, owns only ephemeral loopback servers/SQLite fixtures, and discards inherited business configuration. Do not run the one-use API pause helper again or infer another process-interruption grant from these commands. Python source edits still require a safe reload context.

### Development-process and preservation boundary

The separately approved exact API family38196/8648/9744 was paused before Python edits. After all source changes/static checks, the helper restored root32048; independent no-proxy `GET http://127.0.0.1:8000/health/live` returned200/alive. State: `tmp/qa-vex014c-evidence/api-pause-state.json`. No unrelated process/container was stopped or restarted. Restoration is liveness, not proof the new migration exists. Ordinary existing application startup behavior is not an independent permanent-data preservation audit.

**No PostgreSQL lifecycle or migration execution, provider operation, branch, commit or push occurred.** The new snapshot table is unavailable in an existing installation until its separately authorized migration is applied; do not use the normal business database to try this feature now. The UI does not automatically query/save new history on page load. Only owned synthetic SQLite files/processes were used for behavioral testing. Original52 baseline hash remains `73cf8755f1df7e54f977b9e7af485d11808104554310c902623d56d91b0a1909`; original A gate SHA256 remains `4a6a0716a15354c6ca872a2967c7398eca2883116c5caae5d88cfbddda6446a0`.

Independent final source hashes also match the pre-package completed handoffs: Opportunity `DE5CC6E284585D45207FE0CF3DA553B31C2FB5F710535B11D420C8396E2327BE`, Economics `BE592460B542D09DB1F16134054ECAFBF623F4855DE6B5A2AD11D48F8269370D`, Catalog `E215D20AAC14A450418CE3CB68D7D595B86C46B8AB7A1C6A6D2485476FEAEBF0`, shared fixture `650B15071BE9B1A6E5D745B49C9552A22C5027CDFF9762E05CF6B087326CAB11`. Their historical browser evidence is preserved, not represented as another fresh integrated replay here.

## Prepared PostgreSQL replay — NOT EXECUTED

Separate fresh authorization must cover exactly one `vayujit_qa<16hex>_test` lifecycle on the already approved loopback55432 instance, QA role `vayujit_qa_admin`, and starting only its attested container if necessary. Instance ID must be `389b97d2-a4cd-4d9b-972e-6bb2bf5785eb`. No historical grant is reused. Setting an approval-reference environment value is a correlation mechanism, **not authorization**.

The prepared test uses canonical APIs/authentication via FastAPI TestClient, not a Chrome-plus-PostgreSQL adapter. It creates one synthetic owner/Product, two manually recorded unverified suppliers, requirement/RFQ/quotes; migrates/checks head; saves/replays a comparison; independently reads exact raw/normalized price, INR, identities and audit in a fresh read-only PostgreSQL process; attempts forbidden snapshot UPDATE/DELETE; tests same-key and quote-update races; logs out401 and signs in again to reconstruct history. Prices on the Product stay UNKNOWN and providers DISABLED with kill switches on. Full real-authenticated **browser** PostgreSQL coverage remains a separate unverified assertion.

Future owner-executable PowerShell sequence, from repository root, **only after a fresh explicit grant**:

```powershell
# Do not run under the current source-only authorization.
& .\scripts\qa-postgres.ps1 -Action Status
# If stopped, Start requires the separate exact attested-container grant.
& .\scripts\qa-postgres.ps1 -Action Environment
$env:QA_PHASE = 'VEX014C'
$env:QA_VEX014C_APPROVAL_REFERENCE = Read-Host 'Fresh owner-message:<approved-reference>'
$env:QA_ORIGIN = 'http://127.0.0.1:4200'
$env:PYTHONPATH = (Get-Location).Path + ';' + (Join-Path (Get-Location) 'apps/api')
$token = [Guid]::NewGuid().ToString('N').Substring(0,16)
$output = Join-Path (Get-Location) ('tmp\qa-vex014c-postgres\' + $token)
# Do not precreate the leaf directory; the harness requires it to be fresh.
$probeListener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,0)
$probeListener.Start()
$qaPort = $probeListener.LocalEndpoint.Port
$probeListener.Stop()
& $env:QA_PYTHON -m qa.fixture_server --port $qaPort --output $output --token $token --migrate --pytest test_vex014_durable_postgres.py
$replayExit = $LASTEXITCODE
& node qa/vex014c-pg-probe.mjs absent $output
$absenceExit = $LASTEXITCODE
if ($replayExit -ne 0 -or $absenceExit -ne 0) { throw 'REPLAY OR CLEANUP NOT CERTIFIED; PRESERVE EVIDENCE AND STOP' }
```

Protected environment loader prints no credentials. New-phase guards require the exact instance, fresh purpose/reference/path, lifecycle/token/role/marker/OID and both app/test URLs before fixture reset. Independent probe opens read-only transactions. Existing guard handles only the created database, non-FORCE; final signed DROPPED and independent absence/zero-session proof are mandatory. If cleanup blocks: retain artifacts, report CLEANUP BLOCKED, **stop before recovery or another lifecycle**. No new listener is started in pytest mode; pools/owned test threads are closed before guarded cleanup. The prepared source has formatting/compile/static checks only; no runtime PostgreSQL PASS is claimed.

## Remaining criteria and next bounded task

### Authorized persisted replay plan — 19 November 2026

The owner subsequently authorized exactly one fresh marked lifecycle on the attested loopback55432 QA instance, including start of that exact container if needed. The source-only/NOT EXECUTED statements above describe historical evidence and are not this new execution's outcome. Separate approval covers temporary pause/restore of the normal development API for QA-source safety. Existing installation migration remains prohibited.

Pre-provision plan: preserve the prepared API test; extend it within the same database to exercise conflicting-key requests, owner/unauthenticated rejection, explicit recompute and concurrent HTTP retries/quote races. Add one manually created synthetic opportunity pointing at the exact existing synthetic Product, without inventing live research evidence. A real loopback ASGI server and restricted static reverse proxy will expose normal authentication/APIs to Chrome desktop/mobile. Browser checks save/history/reload, old frozen body, explicit linked recompute, logout204/protected401 and a fresh sign-in. No mocked authentication or API responses. Independent fresh-process read-only PostgreSQL probes compare exact API/browser snapshot bodies and monetary strings. The only dependency injection remains the existing guarded QA session factory, not authentication or business authority.

Use the existing signed instance/role/OID/token/marker and Alembic guards. Retain attempt-specific reports/screenshots/traces, sanitized failures and source hashes. One database only; recoverable test-adapter retries, if needed, must stay inside that lifecycle. Close owned API/browser/proxy resources before guarded deletion; independently prove signed DROPPED, database absence, zero sessions and owned process/listener absence. If cleanup blocks, stop without recovery or another lifecycle. No provider or normal-installation migration is included. Outcome pending below.

1. Fresh authorized PostgreSQL migration/trigger/precision/idempotency/concurrency/reconstruction/cleanup replay above. Estimate0.5–1.5 engineering days, MEDIUM confidence; dependencies are explicit fresh authorization and attested available infrastructure. No source migration to the business database is implied.
2. Non-identity unit/pack conversion, authoritative FX rate/date/source, versioned canonical SupplierProduct/commercial-term linkage and landed/extra-charge/Economics integration remain unimplemented. Originals remain preserved, unsupported conversions blocked; no UNKNOWN is zero.
3. Historical raw precision cannot be reconstructed; real new-UI server-session invalidation, WP7B speech/native zoom/applicability, original axe findings/manual contrast provenance, Ads502, PostgreSQL timestamp attribution and financial-history limitations remain open at their prior scopes. PC-first backup certification remains PARKED.

Stop after this package. Neither full VEX-014 nor application/release certification is closed.
