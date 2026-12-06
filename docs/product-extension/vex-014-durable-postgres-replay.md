# VEX-014-C — Authorized PostgreSQL replay, 19 November 2026

**Subsequent20 November retry:** [report](vex-014-durable-postgres-retry.md) / [results](vex-014-durable-postgres-retry.json). The separately authorized one-database retry passed its integration test and14 real-authenticated desktop/mobile browser groups, with independent PostgreSQL body agreement and cleanup. The19 November failure, timeout and evidence below are historical and unchanged; they are not silently converted to PASS. Full VEX-014 remains PARTIAL and the existing installation migration remains pending.

20 November retry plan (new explicit grant): retain the19 November failed run unchanged. Before provisioning, run exact Python→Node environment discovery from the intended test source and the same adapter's1440px desktop/390px mobile contexts with keyboard focus. Write new launch-only evidence outside the historical run. Controller must reject provisioning without that fresh, matching-grant/source-hash PASS. Then use exactly one new marked database, verify current Alembic heads, canonical API assertions and real-authenticated browser save/history/reload/fresh-sign-in, independently read exact browser/API snapshot bodies and INR from PostgreSQL, and guardedly clean up. Retain each failed attempt; bounded same-database retries only, never another lifecycle. Outcome will be added as a dated overlay, not a replacement of the historical failure. No existing-installation migration, live provider or normal-process interruption is authorized by this retry.

**REPLAY INCOMPLETE / BROWSER LAUNCH DEFECT CORRECTED / CLEANUP VERIFIED. Full VEX-014 remains PARTIAL.**

One authorized database was created, migrated, tested and guardedly deleted. The single integration test failed at browser initialization after its preceding PostgreSQL/API assertions completed. No browser seller checks or browser/database agreement may be counted as PASS. The late same-database retry request was submitted after the bounded600-second retry window had expired and cleanup completed; it did not execute. No second database or recovery was attempted.

## Authorization, instance and exact scope

- Owner authorized one fresh `vayujit_qa<16hex>_test` lifecycle on the previously attested `vayujit-qa-postgres`, loopback `127.0.0.1:55432`, role `vayujit_qa_admin`. Container start was included but not needed: it was already running.
- Attested instance `389b97d2-a4cd-4d9b-972e-6bb2bf5785eb`; container `a06480a4e71135da13f225685c8809b0d30255cf53209d93bb0123097b1fec23`.
- Token `db1618d9f9556c55`; database `vayujit_qadb1618d9f9556c55_test`; evidence root `tmp/qa-vex014c-postgres/db1618d9f9556c55/`.
- Protected configuration loaded with the existing `qa-postgres.ps1 -Action Environment`. No credentials/raw command output/auth cookies were retained. Existing signed lifecycle, marker/creation token, owner/OID and migration guards remained active. Guard-supported bounded DROP timeout90000ms was chosen before provisioning; no FORCE, recovery or deletion bypass.
- Separate user approval covered pause/restore only of the normal auto-reloading development API. The exact root32048/family was paused; after source checks it was restored as root49232. Independent `/health/live` returned200/alive. The frontend and PostgreSQL containers were not stopped. Liveness is not migration/readiness certification.
- The existing installation's migration remains pending separate authorization. No QA commands migrated or modified its permanent/golden data. Ordinary existing application startup behavior on approved restoration is not an independent contents-preservation audit.

## What actually ran

Alembic upgraded the disposable database to the single expected head `20261208_0151`. A fresh independent process verified head, exact owner/instance/OID/marker and read-only transaction. Canonical APIs created one synthetic owner, brand, Product with unknown prices/cost, manually entered unverified suppliers, requirement/RFQ and typed quote versions. A manually entered synthetic opportunity linked that exact Product for the intended browser route; it was not live research or evidence.

The integration test reached its browser subprocess assertion (attempt1 source line434) after the following API/service assertions. These are **completed prefix assertions in a subsequently failed test**, not a separately passing end-to-end integration suite. Detailed concurrency outcome IDs/winning order were not retained because the success-only final result writer was never reached; do not invent them.

| Requirement | Evidence/disposition in this attempt | Exact limitation |
|---|---|---|
| Migration/head | Independently VERIFIED: `schema-proof.json`, `readback-proof.json` | Only disposable DB; no normal-installation upgrade |
| Save/sequential replay | Prefix assertions completed: normal APIs saved and exact same-key replay returned the same ID | No final passing integration report |
| Independent monetary/identity agreement | Independently VERIFIED: snapshot `65caf584-8846-4d43-ba98-d0b80911429b`, Product `2df420f1-3446-4aff-aaad-28f4485ac124`, INR, raw `12345678901234.5678`, normalized `10.1001`, quantity100 PIECE, ties1/1, one creation audit | API/database fields verified; `browser_snapshot_bodies_verified` is explicitly empty |
| Immutability | Prefix UPDATE and DELETE tests required PostgreSQL trigger SQLSTATE `P0001`; rollback after each; frozen payload equality after quote revisions | Not a passing standalone test; no supported quote-deletion API exists, so no new delete operation was invented |
| Stale and explicit recompute | Prefix stale assertions and new child/parent API save assertions completed | Keyboard recompute not executed |
| Same-key concurrent retry | Prefix production-service and independent real-authenticated API-client retries required identical IDs; sequential retry repeated the result | Exact outcome IDs not retained; PostgreSQL winner ordering not claimed |
| Conflicting payload | Prefix changed RFQ version / changed parent same-key requests required409; extra owner payload required422 | Fresh complete run still needed |
| Quote/save race | Prefix service and authenticated HTTP races accepted only coherent reviewed fingerprint or explicit409; saved prior result became stale | Actual race winner not retained; no deterministic ordering claim |
| Auth reconstruction | Prefix normal owner setup/password/session authority, logout204/protected401 and fresh API sign-in/frozen-body equality completed | TestClient auth is real but is not browser sign-in; mobile keyboard logout remains unverified |
| Owner scope | Prefix unauthenticated spoofed owner header401; random non-owner service identity404/empty history | No second owner was created or single-owner constraint weakened; this is not shared-database multi-tenant certification |
| HUMAN/provenance/unknowns | Read-only proof: RFQ approved_at remainsNULL/not_sent, one owner, zero marketplace accounts, Product price/costNULL | No supplier selection/approval/dispatch/provider operation was performed |
| Real persisted browser | **NOT EXECUTED:0 checks**; initialization failure `PlaywrightError` before browser version/sign-in/network calls | No screenshots, axe scans, UI save/reload, keyboard/mobile or browser/database agreement from this run |

### Browser-launch root cause and correction

The Python test launched Node with only SystemRoot/TEMP/TMP/PATH. That environment dropped Windows installation-discovery variables needed by Chrome in this invocation. Added only necessary non-secret host variables: LOCALAPPDATA, PROGRAMFILES, PROGRAMFILES(X86), USERPROFILE and APPDATA. No protected QA admin configuration is passed to the browser child; synthetic login credentials stay transient and no trace/storageState is retained.

A first direct Node differential probe passed for both environments and did **not** prove the cause. The subsequent **exact Python→Node adapter launch-only reproduction** established it:

- `launch-only-original.json`: `BROWSER_LAUNCH`, `CHROME_INSTALL_DISCOVERY_FAILED`, zero application requests.
- `launch-only-corrected.json`: `LAUNCH_ONLY_PASS_NO_DATABASE_REQUESTS`, Chrome157.0.8103.78, zero application requests; browser/proxy closed and endpoint absent.

Command actually executed after database cleanup:

```powershell
node qa/vex014c-chrome-preflight.mjs --python tmp/qa-vex014c-postgres/db1618d9f9556c55
```

This reused retained identity files only, did not reconnect to/recreate the deleted database and did not exercise authentication. The launch-only mode writes separate files and preserves the original failed browser report. It is not a persisted journey PASS.

The controller now claims an atomic owner-reference use file before provisioning; this run's grant is explicitly consumed. A reference is not itself authorization. Future retries after cleanup require a new explicit grant and reference; the closed lifecycle cannot be reopened by a late retry file.

## Counts and evidence

| Executed check | Result |
|---|---|
| PostgreSQL integration test | **0 PASS /1 FAIL**, at browser subprocess initialization; no skipped test |
| Persisted browser journey | **0 checks executed**, initialization FAIL;0 screenshots/axe scans |
| Exact nested original launch probe | FAIL as expected, installation discovery reproduced |
| Exact nested corrected launch probe | PASS, launch/close only; not authentication or DB evidence |
| Snapshot service/ORM/audit isolated SQLite |19 PASS: `tmp/qa-vex014c-evidence/backend-1795063041109/report.json` |
| Preserved normalization isolated SQLite |17 PASS: `tmp/qa-vex014b-evidence/backend-1795063045867/report.json` |
| Preserved A source-contract checks |39 PASS: `tmp/qa-vex014-evidence/backend-1795063048567/report.json` |
| Node QA |240 PASS, including10 C guards;2 additional guards added here |
| Production Angular build |PASS; initial427.40kB/Sourcing lazy74.56kB |
| Changed Python quality |Ruff/Black/compileall PASS for the integration test |
| Changed JS |Parser/Prettier and safety guards PASS |
| Angular unit/lint |No application source changed; previous587 Angular/2 historical campaign warnings retained, **not newly rerun** |
| Focused production mypy |Strict PASS on the2 unchanged snapshot model/service files; not whole-repository typing certification |
| `git diff --check` |PASS; historical LF→CRLF notices only |

Primary retained run files: `session.json`, `schema-proof.json`, `readback-proof.json`, `fixture-ids.json`, `attempt-1.json`, `backend-attempt-1.xml`, `attempt-1-persisted-browser-report.json`, `persisted-browser-report.json`, `attempt-1-readback-proof.json`, `owned-http-cleanup.json`, `cleanup.json`, `absent-proof.json`, `resources-proof.json`, both launch-only proofs. Controller record: `tmp/qa-vex014c-evidence/replay-controller-db1618d9f9556c55.json`. No raw stderr/stdout, exception SQL, secrets or private keys were persisted. JUnit failure information is sanitized. Attempt1 remains failed; corrected source does not rewrite that outcome.

## Independent cleanup

`cleanup.json` reports marker-verified guarded deletion. A separate protected-environment invocation of `qa/vex014c-pg-probe.mjs absent` independently confirmed signed `DROPPED`, database absent and0 sessions on the same instance. `resources-proof.json` independently confirms controller29120/child12072 absent, API thread stopped and owned endpoints57346/57349/64618/64620 absent. Docker ID/name/state inventory matches the preflight11-resource list. This inventory is not an inspection of unrelated database contents. No unrelated process was signalled or Docker resource removed.

The bounded retry request arrived after cleanup. It is retained as late evidence and did not cause an attempt2. **One lifecycle used; no recovery, second database, live provider, branch, commit or push.** Backup certification remains parked.

## Changed files and architecture impact

QA only: extended `apps/api/tests/test_vex014_durable_postgres.py`, `qa/vex014c-pg-probe.mjs`, `qa/unit/vex014c.test.mjs`; added `qa/vex014c-persisted-browser.mjs`, `qa/vex014c-replay-controller.mjs`, `qa/vex014c-chrome-preflight.mjs`, `qa/vex014c-replay-resources.mjs`, `qa/vex014c-replay-api-pause.ps1`. Application calculation, snapshot/API/approval source and migration are unchanged. Reports/backlog/roadmap gain dated overlays; original52 baseline retained.

## Remaining VEX-014 criteria — individual disposition

1. **OPEN:** complete passing PostgreSQL integration replay with granular per-stage evidence; first attempt failed despite completed API prefix assertions.
2. **OPEN:** real authenticated desktop/mobile browser save/reload/history/recompute/keyboard/fresh-sign-in; corrected launcher only verified offline.
3. **OPEN:** independent exact browser snapshot-body/INR agreement with PostgreSQL; current verified browser-body list is empty.
4. **OPEN:** record exact concurrent outcome IDs and coherent quote/save race evidence in a passing run. Existing prefix assertions are retained, not erased or treated as whole-suite PASS.
5. **OPEN:** explicit compatible non-identity units/pack conversions; identity-only rules remain.
6. **OPEN:** authoritative cross-currency FX rate/date/source and conversion; cross-currency remains blocked.
7. **OPEN:** versioned canonical SupplierProduct/commercial-term linkage/staleness.
8. **OPEN:** landed/extra-charge/tax/freight normalization and authorized Economics import.
9. **LIMITATION:** historical precision cannot be reconstructed from already rounded records; this run proved exact new submitted value only.
10. **PRESERVED:** HUMAN-only approval, provenance, UNKNOWN semantics, single-owner architecture and separate provider authorization/execution boundaries. No live integration certification.
11. **CLEANUP CLOSED for this token only:** signed absence/process/listener checks passed; no reusable lifecycle permission.
12. **SEPARATE AUTHORIZATION REQUIRED:** existing installation's migration; this replay does not authorize it.

Next bounded action needs a **new explicit one-database QA grant**, because the authorized lifecycle is consumed and absent. Reuse corrected launch preflight, same migration/guards and the prepared tests; run the real persisted browser and retain granular stage evidence before guarded cleanup. Do not automatically start it. Historical WP7B/manual contrast/axe findings, real mobile UI session invalidation, Ads502, PostgreSQL timestamp attribution and financial-history risks stay unchanged. Stop after this report.
