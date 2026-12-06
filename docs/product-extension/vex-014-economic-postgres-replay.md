# VEX-014 Economics linkage — authorized PostgreSQL replay

20 November 2026. **REPLAY INCOMPLETE / FAIL — CLEANUP INDEPENDENTLY VERIFIED. Full VEX-014 remains PARTIAL.**

This is the execution of the new owner grant, not reuse of the historical C lifecycle. Read with [preparation](vex-014-economic-postgres-preparation.md), [structured execution results](vex-014-economic-postgres-replay.json) and [D implementation](vex-014-economic-linkage.md). No application certification or installation upgrade is claimed.

## Authorization, isolation and actual migration

Reference `owner-message:vex014d-20261120-linkage-replay` was claimed once. Exactly one fresh database, `vayujit_qa81b7e44defd6cbaa_test`, was created through the existing signed guards. Three browser attempts used that **same** database, owner and product/supplier graph; none was reset or deleted between attempts. No second lifecycle or recovery occurred.

The expected container was stopped. The existing identity/ACL/label/image/engine/network guards permitted starting only container `a06480a4e71135da13f225685c8809b0d30255cf53209d93bb0123097b1fec23`, `vayujit-qa-postgres`. Fresh attestation confirmed instance `389b97d2-a4cd-4d9b-972e-6bb2bf5785eb`, `127.0.0.1:55432`, role `vayujit_qa_admin`. Protected configuration was loaded without displaying credentials. The QA container remains running after this authorized start; unrelated Docker ID/name/state inventory was unchanged across the lifecycle.

Existing HANDOFF runtime, socket/DNS egress restrictions, DISABLED providers, mutation stop, signed owner/OID/marker/creation-token guards and stdin-controlled non-FORCE cleanup were reused. Alembic upgrade ran against the disposable database. Independent read-only `schema-proof.json` verified actual head **`20261208_0151`**, equal to the repository migration heads, plus exact marker/instance identity. No production/golden database command, live provider, external commercial action or development-process interruption was issued. The normal development API/frontend were not started or stopped. Backup remains **PARKED**.

### Launch gates and startup refusals

Both exact Python→Node→Chrome configurations passed **before provisioning**: `tmp/qa-vex014d-pg-preflight/5d986eb700f3feee/preflight-proof.json`, Chrome **157.0.8103.79**, 1440×1000 desktop and 390×844 mobile. Keyboard focus was verified; application/database requests were zero. Desktop native touch was observed and is not incorrectly prohibited on this hybrid host.

Two shell-level startup refusals occurred before a lifecycle was claimed: default script execution policy refused the loader; a nested quoted command expanded a PowerShell variable and then the stopped container correctly failed attestation. The new explicit `-File` wrapper avoids nested argument expansion. Process-scoped `-ExecutionPolicy Bypass` changes no machine/user policy. The already inspected guarded Start/Status/Environment commands then succeeded. No credential-bearing command arguments or raw subprocess output were persisted.

## Preserved attempts and root causes

All paths below are under `tmp/qa-vex014d-pg-postgres/81b7e44defd6cbaa/`. Reports, screenshots and expected API bodies are copied into `attempt-1/`, `attempt-2/`, `attempt-3/` before a retry. The controller permits only a bounded, explicit `RETRY_SAME_DATABASE` request; it never provisions a replacement database. Credentials remain memory-only; browser traces/storage-state files are deliberately not captured.

| Attempt | Actual browser groups | Failure / disposition |
|---|---|---|
| 1 | 3 PASS, 1 FAIL, desktop | Import, reload/fresh login and stale/recompute/history passed. Negative case: INR→USD update200, incompatible import409, subsequent USD→INR update500. **Confirmed application defect**, not a failed comparison gate. |
| 2 | 0 PASS, 1 FAIL, desktop | Adapter chose the first supplier row, which was now superseded after attempt1. No import request was made. Corrected to choose the exact supplier's **current eligible** row in the newly reviewed comparison; version/ID assertions remain strict. |
| 3 | 3 PASS, 1 FAIL, desktop | Positive import/reconstruction/history again passed. Unconfirmed422 and missing comparison404 passed. Separate USD context creation201 succeeded, then adapter used `changed.context.version` after already unwrapping `.context`. TypeError before the incompatible import request. |

**Application defect `VEX014-D-CONTEXT-AUDIT-REPEAT` (OPEN, P1):** `economic_service.py::_audit` constructs `idempotency_key=f"{action}:{entity_id}"` (lines96–110); `update_context` calls it for every update of the same context (lines222–249). The second update reuses the unique key. Exact QA PostgreSQL log classification reported duplicate key on `ix_audit_events_idempotency_key`; the guarded read-only diagnostic found the first context-update audit at version4 for the failing context. The request sequence and code establish the collision. No raw logs/SQL/customer data were saved. Final post-failure currency was not independently read back, so no additional state assertion is invented.

No application Python was changed in this replay. The separate USD context tests a legitimate incompatible input without mutating positive calculation history, but it does **not** repair or close repeated context editing. Minimal next correction: version-aware context-update audit identity, preserve immutable audit history and existing input idempotency, test at least two material updates and unchanged updates. Do not weaken the unique index or drop audit events.

**Post-cleanup QA correction:** the unwrapped context now passes through tested `contextVersion(changed)`, requiring a UUID-shaped ID and positive integer version. Source-contract regression also rejects `changed.context.version`. This correction has **not** been rerun on PostgreSQL. A new lifecycle is not authorized by the consumed grant.

## Planned assertion ledger

Group counts are not additive with their detailed assertions below. Final attempt: **3 PASS / 1 FAIL / 7 NOT EXECUTED of11 planned browser groups**. Across retained attempts: **6 PASS occurrences / 3 FAIL occurrences**; repeated desktop passes are not additional coverage. Mobile launch passed, but the mobile application journey did not execute.

| ID / width | Result | Actual evidence / exact limit |
|---|---|---|
| D-PG-01 /1440 | PASS | Real UI `/login`, actual cookie/API responses, auth/me exact owner, context exact Product, source quote/version/comparison, copied original evidence and normalized terms, explicit override/reason/provenance; keyboard record/freeze/calculate. |
| D-PG-02 /1440 | PASS | Reload and exact URL; API logout204; protected context401; old-cookie auth/me401; new browser context and real UI fresh login reconstruct identical input metadata and exact calculation amounts. **Not keyboard UI logout certification.** |
| D-PG-03 /1440 | PASS | Source edit creates new quote version; input STALE; stale calculation PARTIAL; explicit saved comparison recompute and linked input replacement; one active/two historical inputs; old metadata, snapshot payload and complete calculation projection unchanged. |
| D-PG-04 /1440 | FAIL | Actual missing comparison404 and unconfirmed422 passed in attempts1/3; currency incompatibility409 passed in attempt1. Group did not complete: repeated-update500 then final adapter TypeError. UI unavailable-reference/no-fallback and transport approval403 were not reached. |
| D-PG-05 /1440 | NOT EXECUTED | Final disclosure/axe/success screenshot group not reached. Earlier critical input/save/login actions did run by keyboard. No new scoped axe PASS. |
| D-PG-01…05 /390 (five separate rows in JSON) | NOT EXECUTED | No mobile app assertions; launch-only focus is not mobile workflow coverage. |
| D-PG-06 /390 | NOT EXECUTED | Source-change/import race, same-key parallel/sequential retries, conflicting payload409 and persisted audit-count verification not reached. |
| D-PG-READBACK | NOT EXECUTED | Full independent Numeric/JSONB/API/browser calculation agreement was scheduled after browser PASS, which never occurred. Do not infer it from prior C replay or current API values. |
| D-PG-DIAGNOSTIC | PASS, narrow | Fresh-process signed read-only SQL verified current/superseded comparison rows, normalized terms/current version, source IDs and first update audit. `diagnostic-proof.json`. This is **not** the full planned Decimal/history/HUMAN-state readback. |
| D-PG-CLEANUP | PASS | Exact guarded drop, two independent signed absence checks, zero sessions, controller/runtime/listener absence and unchanged unrelated Docker inventory. |

### Exact synthetic identities and calculations

Owner `aa35dcb5-32f5-4082-b704-7eae43f3b384`; Product `f3400abf-2ba3-47e5-968e-ad976d70a762`; opportunity `bd9272c3-be9e-4c71-9532-fa96fd63854c`; canonical supplier `56e5700f-ca98-4a1f-8508-3c1d9f992a50`; source supplier `6f3cd8a7-190f-42dc-9aa1-6acf4a19e4dd`. They were created using canonical APIs with synthetic/LOCAL_FIXTURE provenance, not raw SQL seeds or live evidence. Product selling price and acquisition cost were left UNKNOWN; provider accounts were not configured. Full independent SQL checks of those final NULL/approval/account fields were **not executed**.

Final desktop context `17e0dfcc-809a-49cf-8f23-cd9ef6a7e7a7`: imported quote `8117e615-a03f-4a7f-9e6b-1799142de1eb` v2 / comparison `2facad80-6732-4139-a7c5-06500f8ec1f1`, then quote `23427e09-3eeb-4782-b7bd-b1b08aa56d16` v3 / comparison `3a4cf93d-e2b6-44c1-b780-b2ca0a53698f`. Source revisions from failed attempts were retained, not reset; attempt1 covers the original v1 tier/evidence. Every import pins the reviewed IDs/version, never silently substitutes another supplier.

All calculations use100 PIECE, INR, PER_UNIT, MOQ50, `landed-cost-v1` / `known-cost-v1`; no invented freight/tax/fees/FX. Actual API exact amounts checked against an independent scaled-integer oracle:

| Calculation | Input × quantity | Total / unit | Result |
|---|---|---|---|
| `793ec327-62aa-4298-8dda-32ce109258c4` |9.25000001×100 explicit ASSUMED override|925.00000100 /9.25000001|PARTIAL; FREIGHT missing |
| `55233738-439d-44c9-a85a-9391daf7941f` |Same frozen override after source edit|925.00000100 /9.25000001|PARTIAL plus stale-input warning |
| `e61940e2-ecb8-4842-9e5d-541964fd94cf` |14.0001×100 after explicit replacement|1400.01000000 /14.00010000|PARTIAL; FREIGHT missing |

These are real API/browser assertion results backed by the task database during execution, **not independently certified SQL Decimal agreement**. The planned mobile15.0001 case and concurrency16.0001 case did not run. Additional pure calculator5 cases passed offline, including UNKNOWN→INSUFFICIENT; zero included subtotal is not known product cost.

`opportunity_id`, `supplier_id`, `economic_context_id` are **URL-restored selection context**. PostgreSQL-backed APIs supplied the actual input/quote/comparison/snapshot/calculation records after a fresh login. Fresh sign-in was tested in a new browser context; a backend process restart/power-loss recovery was not tested. The independent SQL proof remains only the narrow diagnostic above.

HUMAN input confirmation is not supplier selection, RFQ approval, provider authorization or permission to publish. Normal transport forbids approval/dispatch/provider writes, but the planned explicit forbidden-request403 and final SQL approval-state assertions were not reached. No commercial action was executed; this is not a new backend approval-authorization certification.

## Actual regression / quality results

- Focused QA **23 PASS**, XML `tmp/qa-vex014d-pg-evidence/execution-unit-final.xml`; includes pure unwrapped-context behavior, current-eligible source contract, guards/Decimal/source generation. Full Node **265 PASS /0 fail/skip**, `execution-all-node.xml` (includes23, not additive).
- Existing actual-service/ORM SQLite **17 PASS**, `tmp/qa-vex014d-evidence/backend-1795198493288/report.json`. Identity stand-ins/SQLite regex adapter; not PostgreSQL concurrency evidence.
- Pure production calculator **5 PASS**, `tmp/qa-vex014d-pg-evidence/decimal-check-1795198494183.json`; not a database test.
- Focused Angular **18 PASS /2 files**, recorded-input and sourcing-economics-workspace. An earlier command passed9 recorded-input tests but its second glob matched no file; the corrected18-test run is final and not additive. Full historical Angular/build claims are preserved, not rerun or upgraded by this QA-only package.
- Repeated no-database launch proofs: `3a429c12a899d7ac`, `9ae175c888c219fd`; final **post-cleanup** corrected-source proof `5c708cd070514d85` (two configurations PASS). These are not additional grants or persisted reruns.
- JS syntax, generated Python AST, PowerShell parser, Prettier and `git diff --check` checks recorded below/JSON. No new application Python/migration/Angular source change; production rebuild/Ruff/Black/mypy of unchanged production code not re-certified here. Historical debt remains.

Offline reconciliation `execution-quality.json` verifies original52 baseline SHA256 `73cf8755f1df7e54f977b9e7af485d11808104554310c902623d56d91b0a1909`, unchanged application/lifecycle-guard hashes, final corrected-source launch binding, retained attempts, actual API Decimal strings/oracle and cleanup reports. JSON evidence credential-pattern scan had0 matches; this is a bounded pattern check, not a secret-custody audit. It loads no private configuration and cannot substitute for the missing SQL proof.

### Exact commands used

The following invocation is retained as **historical execution**, not permission to rerun: the approval is consumed and the database is absent.

```powershell
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File qa/vex014d-pg-execute.ps1 -Reference owner-message:vex014d-20261120-linkage-replay -PreflightProof tmp/qa-vex014d-pg-preflight/5d986eb700f3feee/preflight-proof.json -StartAttestedContainer
```

Non-database regression commands:

```powershell
node --test qa/unit/vex014d-pg.test.mjs
node --test qa/unit/*.test.mjs
apps/api/.venv/Scripts/python.exe -I qa/vex014d_backend_check.py
node qa/vex014d-pg-decimal-check.mjs
npm.cmd run test --workspace @vayujit/web -- --include=src/app/intelligence/recorded-quote-input.component.spec.ts --include=src/app/intelligence/sourcing-economics-workspace.component.spec.ts
git -c safe.directory=C:/Users/jithe/Documents/vayujit-os diff --check
```

JUnit counts and immutable runtime artifacts above are the actual execution record. `vex014d-pg-evidence-check.mjs` uses exclusive evidence creation and a fresh time-bound launch proof; it is not an indefinitely repeatable lifecycle command.

### Changed source files

QA only: `qa/vex014d-pg-{profile,browser,controller,probe}.mjs`, `qa/unit/vex014d-pg.test.mjs`; new `qa/vex014d-pg-execute.ps1`, `qa/vex014d-pg-readonly.ps1`, `qa/vex014d-pg-diagnostic.mjs`, `qa/vex014d-pg-log-diagnostic.mjs`, `qa/vex014d-pg-evidence-check.mjs`. Existing production and lifecycle authority hashes are unchanged. Reports/results, preparation/implementation pointers, dated backlog/roadmap overlays updated; original52 candidate records remain unchanged.

## Cleanup and stopping decision

`cleanup.json`: child exited0, exact signed guarded drop PASS. `absent-proof.json` and fresh-process `final-absent-proof.json`: database absent, **active_sessions0**, signed lifecycle DROPPED. `resources-proof.json`: controller PID376 and runtime PID3364 absent, API port56064 absent, browser closed, final web port64741 absent. Every attempt's browser/proxy reported closure and endpoint absence. No process signals or cleanup recovery were used. Earlier attempt web ports remain recorded in their reports. Evidence and failed screenshots survive database cleanup.

Additional independent OS inspection (`all-attempt-resource-inspection.json`) found **zero listeners** on all attempt web/API ports64741,49722,58147,56064 and **zero exact-token replay Node/Python processes**. Browser closure comes from all attempt reports; an independent Chrome PID-level baseline was not captured, and is not invented.

**Current classification: VEX-014 PARTIAL / ECONOMICS POSTGRESQL REPLAY INCOMPLETE / CLEANUP VERIFIED.** Stop after this lifecycle. Next bounded proposal: fix and behaviorally regress the versioned context-update audit defect; retain both QA adapter corrections, then request a **new** one-database grant if a full persisted retest is desired. Do not reuse this consumed approval. Existing installation migration151 remains separately pending; no business database upgrade was attempted.

Remaining full criteria stay individually open: mobile D reconstruction/keyboard/axe, complete error/no-fallback/HUMAN checks, D concurrency, full independent SQL agreement; reviewed SupplierProduct/SupplierCommercialTerm promotion/guided selection; non-identity unit/pack conversion; authoritative FX; landed freight/tax/fees/extras; unsupported quote deletion; keyboard UI logout real-session evidence; historical precision/financial-history limitations. Preserve the two prior manual contrast passes and original axe findings, WP7B speech/native zoom/applicability, Ads502 and PostgreSQL timestamp attribution risks. Backup remains PARKED. No live-provider certification, branches, commits or pushes.
