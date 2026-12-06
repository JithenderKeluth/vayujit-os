# VEX-014 durable-comparison PostgreSQL retry — 20 November 2026

**BOUNDED REAL-AUTHENTICATED POSTGRESQL / BROWSER REPLAY PASS — CLEANUP VERIFIED. Full VEX-014 remains PARTIAL.**

This is the separately authorized20 November retry, not a rewrite of the19 November failed attempt. Exactly one fresh database was used under this grant; one integration attempt passed. No same-database retry, blocked-cleanup recovery or second database was needed. The old failure and raw artifacts remain retained at `tmp/qa-vex014c-postgres/db1618d9f9556c55/`.

## Authorization and safety

- Reference `owner-message:20261120-durable-comparison-retry`, consumed once by the atomic use-file guard.
- Exact database `vayujit_qa308aa4f9c8923623_test`; token `308aa4f9c8923623`.
- Attested `vayujit-qa-postgres`, instance `389b97d2-a4cd-4d9b-972e-6bb2bf5785eb`, container `a06480a4e71135da13f225685c8809b0d30255cf53209d93bb0123097b1fec23`, `127.0.0.1:55432`, `vayujit_qa_admin`. Already running; no start/stop was required.
- Protected environment loader and existing signed lifecycle/OID/owner/marker/creation-token guards reused. No credentials printed or included in browser environment/report. Providers DISABLED; kill switches/emergency stop asserted; no provider accounts connected.
- Only QA JavaScript and documentation changed. No production Python, migration or Angular application source change; no development-process interruption. No permanent/golden data commands, live-provider actions, branches, commits or pushes. Backup remains PARKED.
- The existing installation’s migration is **still pending separate authorization**. Successful disposable migration is not that authorization.

## Mandatory pre-provision launch gate

The exact Python→Node invocation derives its environment-key allowlist from the intended integration test’s AST. It runs the same browser adapter, installed Chrome and shared context options used by the persisted replay, without application/API/database requests. The controller requires a fresh PASS matching the current grant and Python-source hash before claiming/provisioning a lifecycle.

Retained preflight attempts, all before provisioning:

| Proof folder under tmp/qa-vex014c-preflight | Result | Evidence |
|---|---|---|
| bb6fff95f9ee10e4 | FAIL | Chrome launched, context assertion failed before detailed observations; exact failing assertion was not retained. No database provisioned. |
| 10e0dbb5835b62ac | FAIL | Detailed desktop observations: correct1440×1000 viewport and keyboard focus, native touch=true. A newly added desktop touch=false assumption was invalid on this hybrid Windows host. |
| b4dacde288343e96 | PASS | Exact environment; desktop1440×1000/isMobile=false and mobile390×844/isMobile=true/hasTouch=true, keyboard focus in both. Native desktop touch recorded, not falsely required to be absent. Chrome157.0.8103.78. |

The correction removes an invented hardware assumption in the QA launch probe, not an application assertion or accessibility threshold. Mobile touch support remains required. Each proof lives in a new exclusive folder; historical launch/replay evidence is not overwritten.

Actual preflight command:

```powershell
$env:QA_VEX014C_APPROVAL_REFERENCE='owner-message:20261120-durable-comparison-retry'
node qa/vex014c-chrome-preflight.mjs --intended
```

## Runtime, data and persistence evidence

Alembic applied the current chain to the disposable database; independent schema/readback probes verified the actual single head `20261208_0151`. Normal application APIs created one synthetic owner/brand/Product, two manual unverified suppliers, sourcing requirement/RFQ/typed quote versions and a manual opportunity linked to the exact Product. No live evidence or HUMAN approval was fabricated. Actual authentication/session middleware was used. The existing QA override selects the guarded PostgreSQL session factory only, not the current user or business authority.

Identities:

- Owner `136fa067-da9a-412d-89a3-889554c84c0d`.
- Product `b3516825-c269-43a6-aee6-bc89dc17e7e4`.
- Opportunity `97f86c94-11d2-4c3a-a672-d59dae51f826`.
- RFQ `f53074be-4770-415c-a506-2e1b05d96a13`.
- Original snapshot `01ddce57-9813-4874-a148-765d7e1b6d8a`.
- Desktop recompute child `9433ca96-b3eb-4ddb-8310-cea647169d5c`.
- Mobile recompute child `1ade7817-b2b1-40e2-b041-1d259039a021`.

A separate fresh process opened a read-only PostgreSQL transaction, re-attested exact instance/role/OID/marker/head, and checked original scalar `12345678901234.5678`, normalized `10.1001 INR`, requested100 PIECE, advisory tied ranks1/1, original evidence and one initial creation audit. Product selling price/cost remainedNULL/UNKNOWN, marketplace-account count0 and RFQ approvalNULL/not_sent. No UNKNOWN was converted to zero.

After the browser replay, that independent process compared **four complete returned snapshot bodies across three unique snapshot IDs** against JSONB values, including both browser-created children and the frozen original. It verified exact owner/Product identities as well. This is real PostgreSQL agreement, not SQLite or mocked persistence. It is not a server crash/power-loss/backup-restoration certification.

Browser route context restores `opportunity_id` and `rfq_id` from the URL. The linked Product comes from persisted opportunity/requirement references; saved commercial inputs, reasons, version/evidence, normalized output and history come from PostgreSQL via normal APIs. The browser explicitly reopens the exact saved version after reload/sign-in; no automatic latest-version or alternate-product substitution is counted as persistence.

The manual suppliers are exact RFQ members, not real supplier-discovery evidence. The route uses opportunity/RFQ context without asserting a full selected-supplier discovery handoff. This is comparison certification, not end-to-end supplier acquisition or landed-economics certification.

## Required scenario ledger

PASS means the named assertion completed in the passing integration/browser run and its referenced artifact supports it. NOT EXECUTED rows are explicit unsupported, separately authorized or out-of-scope cases. These43 rows are requirements/assertion groups, **not43 independent framework tests**; the actual counts are below.

| Stable scenario ID | Scenario | Result | Observed scope / limitation |
|---|---|---|---|
| R01 | Exact Python→Node desktop/mobile preflight before provisioning | PASS | Separate matching-grant/source-hash proof; Chrome157;1440x1000 keyboard,390x844 mobile/touch keyboard. See preflight reference. |
| R02 | Attested instance, marker/token/ownership and actual migration heads | PASS | Expected and actual single head20261208_0151 on127.0.0.1:55432. |
| R03 | Canonical synthetic graph and real API owner authentication | PASS | Normal APIs; one owner/Product/manual-unverified suppliers/requirement/RFQ/quotes/manual opportunity. DB session override only; no auth override. |
| R04 | Comparison save and exact sequential same-key replay | PASS | Same snapshot ID; initial snapshot creation audit count1. |
| R05 | PostgreSQL UPDATE immutability | PASS | Raw UPDATE must raise trigger SQLSTATE P0001; rolled back. |
| R06 | PostgreSQL DELETE immutability | PASS | Raw DELETE must raise trigger SQLSTATE P0001; rolled back. |
| R07 | Frozen history after quote revisions | PASS | Original payload equality asserted after service/HTTP quote edits and browser child saves. |
| R08 | Stale-dependency detection | PASS | Original becomes STALE; immutable body remains unchanged. |
| R09 | Explicit API recompute retains parent and creates new history | PASS | New reviewed fingerprint/key; recompute_of original; API child ID545f7f94-02bf-4b1c-a806-821aaa7e593c. |
| R10 | Concurrent production-service same-key retry | PASS | Both service operations return one ID; concurrent_same_key_same_id=true. |
| R11 | Concurrent authenticated HTTP same-key retry and subsequent replay | PASS | Independent clients use real cookies/auth. Both return545f7f94-02bf-4b1c-a806-821aaa7e593c; sequential retry same ID. |
| R12 | Conflicting same-key payloads | PASS | Changed expected RFQ version or recompute parent requires409; no history mutation. |
| R13 | Service quote-change/comparison-creation race | PASS | Observed coherent reviewed snapshot4df30c85-1ebb-4779-82a3-758b512314cb then STALE; alternate permitted409 was not the observed winner. |
| R14 | Authenticated HTTP quote-change/comparison-creation race | PASS | Observed coherent reviewed snapshotb34a6084-61aa-4b73-806b-5f51dc5cd4d8 then STALE; exact evaluation fingerprint checked. |
| R15 | API logout/rejection/fresh-login reconstruction | PASS | Actual logout204, protected401, password sign-in and exact frozen-body equality. |
| R16 | Owner-scoped denial and ignored impersonation inputs | PASS | Random non-owner service identity404/empty list; unauthenticated spoofed owner header401; extra owner payload422. No second installation owner created. |
| R17 | Independent PostgreSQL API precision/identity/audit agreement | PASS | Fresh read-only process; original12345678901234.5678, normalized10.1001 INR,100 PIECE, ties1/1 and exact source evidence. |
| R18 | Independent PostgreSQL agreement with browser/API snapshot bodies | PASS | Four exact body comparisons across three unique snapshots, including both browser-created children. |
| R19 | HUMAN boundary, unknown prices, provenance and disabled providers | PASS | RFQ approval NULL/not_sent; Product price/costNULL; zero marketplace accounts; DISABLED and kill switches asserted. Seller-entered evidence remains unverified. |
| B01-1440 | real sign-in protects exact Product/opportunity/RFQ route | PASS | Real Chrome viewport1440; no mocked authentication or API responses. |
| B02-1440 | old persisted comparison remains frozen and stale after quote revision | PASS | Real Chrome viewport1440; no mocked authentication or API responses. |
| B03-1440 | keyboard explicit recompute then reviewed save creates a distinct linked snapshot | PASS | Real Chrome viewport1440; no mocked authentication or API responses. |
| B04-1440 | reload preserves URL context and exact history version reads PostgreSQL | PASS | Real Chrome viewport1440; no mocked authentication or API responses. |
| B05-1440 | missing snapshot never substitutes another version | PASS | Real Chrome viewport1440; no mocked authentication or API responses. |
| B06-1440 | frozen history keyboard and axe retain advisory HUMAN boundary | PASS | Real Chrome viewport1440; no mocked authentication or API responses. |
| B07-1440 | real API logout204 revokes old session and fresh browser sign-in reconstructs exact history | PASS | Real Chrome viewport1440; no mocked authentication or API responses. |
| B01-390 | real sign-in protects exact Product/opportunity/RFQ route | PASS | Real Chrome viewport390; no mocked authentication or API responses. |
| B02-390 | old persisted comparison remains frozen and stale after quote revision | PASS | Real Chrome viewport390; no mocked authentication or API responses. |
| B03-390 | keyboard explicit recompute then reviewed save creates a distinct linked snapshot | PASS | Real Chrome viewport390; no mocked authentication or API responses. |
| B04-390 | reload preserves URL context and exact history version reads PostgreSQL | PASS | Real Chrome viewport390; no mocked authentication or API responses. |
| B05-390 | missing snapshot never substitutes another version | PASS | Real Chrome viewport390; no mocked authentication or API responses. |
| B06-390 | frozen history keyboard and axe retain advisory HUMAN boundary | PASS | Real Chrome viewport390; no mocked authentication or API responses. |
| B07-390 | real API logout204 revokes old session and fresh browser sign-in reconstructs exact history | PASS | Real Chrome viewport390; no mocked authentication or API responses. |
| R20 | Scoped frozen-history axe | PASS | Two scoped scans, zero violations/incomplete; not WCAG/manual or original textarea closure. |
| C01 | Guarded deletion and independent database/session absence | PASS | Signed DROPPED, exact DB absent,0 sessions. |
| C02 | Owned process/API-thread/browser/proxy cleanup | PASS | Controller40536/child21336 absent, API thread stopped; browser.close awaited and browser subprocess completed. |
| C03 | Independent replay and preflight listener absence | PASS | Ports59804/59392/54802/53782/58658 absent. |
| C04 | Unrelated Docker inventory preservation | PASS | Current ID/name/state inventory equals preflight baseline; no claim to inspect unrelated contents. |
| N01 | Supported quotation deletion | NOT EXECUTED | No public quotation-deletion route; quote edits satisfy the requested edit-or-supported-deletion condition. |
| N02 | Mobile/desktop UI logout control | NOT EXECUTED | API logout and fresh browser sign-in tested; no keyboard UI-logout interaction. Existing separate mobile UI-session invalidation backlog not closed. |
| N03 | Existing installation migration | NOT EXECUTED | Not authorized; only this disposable DB was migrated. |
| N04 | Live provider/marketplace certification | NOT EXECUTED | Prohibited in this task; providers disabled and accounts disconnected. |
| N05 | Non-identity pack/UOM, FX, canonical terms linkage or landed Economics | NOT EXECUTED | Not implemented by this replay; parent VEX-014 remains PARTIAL. |

Per-row full evidence paths and all14 browser checks are in `vex-014-durable-postgres-retry.json#scenarios`. This ledger contains38 PASS,0 FAIL and5 NOT EXECUTED; the earlier two preflight failures and19 November failure remain in their attempt records.

## Actual test counts and checks

| Executed item | Actual result |
|---|---|
| Guarded PostgreSQL integration |1 PASS,0 FAIL; one attempt, no skips |
| Real-authenticated Chrome groups |14 PASS,0 FAIL:7 each at1440 and390 |
| Final exact Python→Node launch/configurations |2 configurations PASS before provisioning; two earlier preflight failures retained |
| Scoped axe on frozen saved comparison |2 scans;0 violations,0 incomplete |
| Node QA |242 PASS,0 FAIL; C subset12 included, not additional |
| Current production Angular build |PASS; initial427.40kB, Sourcing lazy74.56kB |
| Changed JS parser/Prettier/guard checks |PASS |
| Application unit/Python behavior suites |Prior587 Angular and19/17/39 suites preserved; not newly rerun in this QA-only retry |
| Original52-candidate baseline |Retained; final canonical hash verification recorded with the results |
| Manual/WCAG/live-provider certification |Not performed or upgraded |

No browser page errors or off-origin requests were recorded. Sanitized network outcomes:90×200,2×201,2×204,10×401 and2×404. The401/404 outcomes are intentional sign-in protection, revoked/missing-reference tests; no500/502 occurred. Real API logout204, replay of the revoked cookie401 and a new browser context with actual /login were tested. **Keyboard interaction with the mobile logout UI was not tested** and its separate backlog status is not closed.

The same-key concurrent HTTP result is `545f7f94-02bf-4b1c-a806-821aaa7e593c`. Service quote/save race returned coherent saved snapshot `4df30c85-1ebb-4779-82a3-758b512314cb`; HTTP race returned `b34a6084-61aa-4b73-806b-5f51dc5cd4d8`. Both accepted the reviewed fingerprint before the later quote revision and becameSTALE. The race’s alternative permitted409 path was not the observed winner; conflicting same-key requests separately required409. No deterministic scheduling/order guarantee is inferred from these outcomes.

Screenshots under the evidence root:
- `attempt-1-1440-persisted-snapshot.png`
- `attempt-1-390-persisted-snapshot.png`

Traces/storageState were intentionally not retained to avoid session-cookie/login-secret persistence; sanitized network paths/statuses, screenshots and exact synthetic body comparisons are retained instead. Scoped axe does not resolve original textarea incompletes or replace manual contrast/speech/native-zoom/applicability verification.

## Guarded cleanup and independent verification

`cleanup.json`: marker-verified non-FORCE deletion, existing guard-supported90000ms timeout. After the controller/child exited, a separate protected invocation of `qa/vex014c-pg-probe.mjs absent` confirmed **signed DROPPED, exact database absent, zero sessions**. `resources-proof.json` independently confirmed controller40536/child21336 absent, owned API thread stopped, browser/proxy closed and ports59804/59392 plus all current-grant preflight ports54802/53782/58658 absent. Docker ID/name/state inventory equals the baseline captured before this run; no unrelated resource was changed or removed. This inventory does not claim to inspect unrelated database contents.

No cleanup block, recovery, second database, process signal or normal-app pause occurred. This one-use grant is consumed; the QA PostgreSQL container remains in its original running state. Backup certification remains parked.

## Retained artifacts / reproducibility

Evidence root: `tmp/qa-vex014c-postgres/308aa4f9c8923623/`. Main artifacts: `session.json`, `schema-proof.json`, `fixture-ids.json`, `attempt-1.json`, sanitized `backend-attempt-1.xml`, `postgres-replay-results.json`, `persisted-browser-report.json`, `browser-expected-snapshots.json`, `readback-proof.json`, `owned-http-cleanup.json`, `cleanup.json`, `absent-proof.json`, `resources-proof.json` and retained attempt-prefixed copies. Controller metadata is `tmp/qa-vex014c-evidence/replay-controller-308aa4f9c8923623.json`. Initial failed/preflight evidence is retained separately; these ordinary files are not claimed as administrator-proof storage.

Executed lifecycle sequence used the protected Environment loader, this grant’s preflight proof, `QA_DATABASE_DROP_TIMEOUT_MS=90000` and `node qa/vex014c-replay-controller.mjs`. Do not rerun that command under this consumed authorization. A future lifecycle would require a separate explicit grant and new reference; no such action is proposed as already authorized.

QA-only changes: `qa/vex014c-chrome-preflight.mjs`, `qa/vex014c-persisted-browser.mjs`, `qa/vex014c-replay-controller.mjs`, `qa/vex014c-replay-resources.mjs`, `qa/unit/vex014c.test.mjs`. They add exact preflight gating/shared context options, preserve proof folders, capture the current Docker baseline and independently inspect every owned endpoint. No changes to application calculations, authentication, approval, snapshot persistence or migration source.

## Acceptance disposition and stop

The bounded saved-comparison PostgreSQL/real-auth/browser/idempotency/concurrency/reconstruction/cleanup replay is now **PASS at this represented scope**. Full VEX-014 stays **PARTIAL / NOT CLOSED** because the following remain separately open:

1. Explicit compatible **non-identity unit/pack conversion**.
2. Authoritative **cross-currency rate/date/source and FX normalization**.
3. Versioned **canonical SupplierProduct/commercial-term linkage/staleness**.
4. **Landed/extra-charge/tax/freight normalization and authorized Economics import**.
5. **Historical lost precision** cannot be reconstructed; exact new submissions only were proved.
6. **Existing installation migration** awaits separate authorization.
7. Separate mobile UI logout/manual accessibility/live-provider/Ads502/PostgreSQL timestamp-attribution/financial-history risks remain at their existing scopes.

No further implementation package is started. Stop after this replay and cleanup.

