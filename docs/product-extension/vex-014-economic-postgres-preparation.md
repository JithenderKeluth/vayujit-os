# VEX-014 Economics linkage — PostgreSQL verification preparation

20 November 2026. **PREPARED / NON-DATABASE CHECKS PASS / POSTGRESQL REPLAY NOT EXECUTED. Full VEX-014 remains PARTIAL.**

Read together with [D implementation](vex-014-economic-linkage.md), [D results](vex-014-economic-linkage-results.json), [latest genuine C replay](vex-014-durable-postgres-retry.md), its structured results and the current backlog. This report adds no new persisted certification to those records.

## Subsequent execution overlay —20 November2026

The owner granted one fresh lifecycle after this preparation snapshot. [Execution report](vex-014-economic-postgres-replay.md) / [results](vex-014-economic-postgres-replay.json): database81b7e44defd6cbaa migrated to actual151; desktop import/reconstruction/history prefix passed, overall replay failed, guarded cleanup independently PASS. The grant is consumed; mobile/concurrency/full SQL readback remain incomplete. Statements below about no grant/no PostgreSQL execution describe the historical preparation only.

## Authorization decision and unchanged installation

The current instruction authorizes preparation and available non-database checks. The earlier C grant was consumed by database308aa4f9c8923623, whose cleanup evidence remains historical. **No current message explicitly authorizes a fresh D PostgreSQL lifecycle.** No protected QA credentials were loaded, PostgreSQL connection opened, database created/migrated/populated/deleted, or container started/stopped in this preparation.

Read-only Docker inspection confirmed the exact existing `vayujit-qa-postgres` ID `a06480a4e71135da13f225685c8809b0d30255cf53209d93bb0123097b1fec23`, running with only127.0.0.1:55432→5432 exposed. This is a container identity/binding observation, **not a fresh signed PostgreSQL/server/role/marker attestation**; that must pass before any future provisioning. The expected instance is `389b97d2-a4cd-4d9b-972e-6bb2bf5785eb`, QA role `vayujit_qa_admin`, database scope `vayujit_qa<16-hex>_test` only.

The owner separately approved an API pause for Python QA edits. Existing exact-family listener guards refused twice before stopping anything. Rather than weaken them or edit watched Python, preparation uses the repository's existing **embedded-Python-in-JavaScript** approach. No Python application, fixture-server, migration, Angular or existing harness source was changed. The unused task-specific pause helper was removed; the original helper/evidence remain intact. Independent final checks found the same development process family26736/42720/35484 with unchanged creation identities and healthy `/health/live`. No restore was necessary. No unrelated process or Docker operation occurred.

## Concrete prepared package

All zero-lifecycle claims here refer to PostgreSQL. The separately labelled existing D regression adapters use ephemeral in-memory SQLite; they do not touch permanent data or establish PostgreSQL persistence.

- `qa/vex014d-pg-profile.mjs`: shared desktop/mobile options, exact paths/phase/reference, source/build fingerprints, independent integer-scaled Decimal oracle, restrictive local-write allowlist and generated Python launch/runtime wrappers.
- `qa/vex014d-pg-preflight.mjs`: runs the **same Python→Node browser launcher** and Chrome configurations intended for the replay, with OS-only environment keys. No app/API/database requests, synthetic lifecycle session or old database is needed.
- `qa/vex014d-pg-controller.mjs`: checks fresh matching-grant preflight/current source and build hashes, claims a grant once using exclusive creation, and launches exactly one fresh signed runtime. There is no automatic second lifecycle, retry, recovery, FORCE, session termination or unrelated process signal.
- `qa/vex014d-pg-browser.mjs`: real application `/login`, real cookies and API responses through an owned loopback proxy; no mocked responses/auth, storage-state file or credential-bearing trace. Normal UI keyboard import, snapshot freeze and calculation, reload/fresh sign-in, source changes/replacement, negative cases and authenticated HTTP races. Screenshots plus path/method/status-only network evidence; credentials/cookies remain memory-only.
- `qa/vex014d-pg-probe.mjs`: fresh-process, read-only SQL agreement using existing `buildPersistedProbe`. Re-attests signed instance/token/owner/OID/marker/heads. Independently verifies source quote-version snapshots, comparisons, EconomicQuoteInput envelopes/Decimal values, immutable snapshots, calculation/breakdown lineage and HUMAN non-approval. Separate final-absence mode never rewrites the first proof.
- `qa/vex014d-pg-resources.mjs`: after controller exit, independently verifies signed database absence/zero sessions and owned process/listener absence; sends no process signals or recovery command.
- `qa/vex014d-pg-decimal-check.mjs`: executes the actual pure calculator functions/constants against synthetic snapshot arguments and checks them against an independent BigInt oracle. It imports no application configuration or database authority.
- `qa/unit/vex014d-pg.test.mjs`: fresh-grant, path, stale/hash/context preflight, one-use, default-deny, environment, parser, Decimal and real-auth-adapter source-contract checks.

### Existing authorities reused, not duplicated

The runtime wrapper calls existing `buildPersistedBootstrap('HANDOFF')`/`qa.fixture_server.run`, requiring the exact approved instance and port before that call. Runtime transport phase HANDOFF remains intentional; the independent session/evidence purpose is **VEX014D_PG**. Existing `QaInstance.create/drop` signatures, marker/token/OID/owner checks and non-FORCE cleanup remain unmodified. `--migrate` is mandatory; actual Alembic heads must equal `ScriptDirectory.get_heads()` (currently151). No pytest reset, Base.metadata shortcut, auth override, direct SQL fixture seeding or new lifecycle engine is introduced.

Protected configuration is loaded only for a future authorized runtime through the existing `scripts/qa-postgres.ps1 -Action Environment`. The child receives only OS keys and the required QA configuration; inherited business/provider configuration is excluded. Existing fixture-server configuration sets strict DISABLED providers, search/external kill switches and external mutation stop, disables `.env` loading and applies socket/DNS egress guards. Existing LOCAL_FIXTURE supplier preparation is explicitly synthetic under DISABLED external configuration; it does not enable live discovery. Static example-domain DNS is an existing fixture mechanism; the guard still refuses an actual external connection.

## Prepared real-data assertions — ALL NOT EXECUTED on PostgreSQL

One synthetic owner/brand/Product/opportunity, one canonical LOCAL_FIXTURE supplier linked to its source supplier, one second manual unverified RFQ supplier, one requirement/RFQ and versioned quotes. Additional evaluation contexts are only for desktop/mobile and concurrency within the **same one database**, never extra owners or databases. Product selling price and cost stay NULL/UNKNOWN; accounts stay disconnected; RFQ approval staysNULL/not_sent and SourcingDecision count remains0.

| ID | Intended normal-entry assertion | Required evidence / current status |
|---|---|---|
| D-PG-01, each width | Real `/login`; exact owner/Product/opportunity/canonical supplier, quote/version/comparison; explicit input choice and override reason; UI freezes and calculates | Actual401→sign-in, `auth/me`, UI/API IDs, copied originals/evidence/normalization and calculation lineage. **NOT EXECUTED** |
| D-PG-02, each width | Reload, API logout204, old cookie rejected401, new browser context and fresh UI sign-in reconstruct same input and calculation | Exact API envelope/amount equality and known deep link; no alternative substitution. **NOT EXECUTED**. Does not test the keyboard logout control |
| D-PG-03, each width | Source version edit causes STALE; new snapshot/result PARTIAL; explicit comparison recompute and input replacement retain old override/snapshot/calculation | New IDs and links, one active/two historical inputs, frozen old calculation/body equality. **NOT EXECUTED** |
| D-PG-04, each width | Missing comparison404, missing confirmation422, incompatible INR/USD context409, unavailable UI reference without fallback; forbidden approval proxy action403 | Actual application errors for read/input cases; proxy-denied approval is a transport check, not certification of backend approval authority. **NOT EXECUTED** |
| D-PG-05, each width | Tab/Shift+Tab/Enter/Space, evidence disclosure and scoped axe; screenshots | Actual authenticated browser evidence; axe incompletes retained, never waived. **NOT EXECUTED** |
| D-PG-06, mobile context | Concurrent source revision/import produces coherent pinned input or409; if imported before revision, the old link becomes explicitly STALE | Both HTTP statuses and exact saved IDs/normalized body. No hybrid old/new terms. **NOT EXECUTED** |
| D-PG-06, same lifecycle | Parallel identical-key imports and sequential retry return one input; changed content under that key409 | Actual owner-authenticated HTTP results and persisted input/audit count. **NOT EXECUTED** |
| D-PG-READBACK | Independent read-only PostgreSQL agreement with all captured API/browser input/snapshot/calculation/comparison bodies and source versions | SQL Numeric versus exact strings, complete JSONB equality, exact owner/Product/source/quote-version identity and unchanged approval states. **NOT EXECUTED** |
| D-PG-CLEANUP | Browser/proxy close; stdin-controlled runtime shutdown/pool disposal; guarded exact drop; fresh absence/zero-session and owned PID/listener checks | Controller, absent-proof, final-absent-proof and resources-proof. **NOT EXECUTED** |

There are11 prepared browser groups (five per width plus one race group), not11 completed tests. A future failed prefix retains screenshots/safe report and incrementally captured expected values. No raw browser/SQL stderr, cookie, password or command argument is persisted. Timeout or unverified browser/resource shutdown must retain **CLEANUP BLOCKED**, not a cleanup PASS. The controller does not recover an interrupted drop or create another database.

### URL restoration is not persistence

`opportunity_id`, `supplier_id` and `economic_context_id` are explicit URL-restored navigation context. PostgreSQL supplies their Product/supplier relationships, quote/version/comparison bodies, imported original/normalized terms, override/reason/provenance, input/snapshot/calculation versions and results. Fresh sign-in must reread those exact records. Neither URL continuity nor an in-memory component signal is accepted as database durability. Real session invalidation uses API logout/old-cookie401; mobile **keyboard UI logout** remains a separate unverified acceptance criterion.

## Exact calculation basis and executed non-database Decimal evidence

All cases use100 PIECE, INR, MOQ50, PER_UNIT, `landed-cost-v1` / `known-cost-v1`, no cost components, freight/FX/customs snapshots or invented fees. Original quotation precision is `12345678901234.5678`, with original evidence `synthetic:offline-quote`; initial valid tier100 has merchandise price10.1001. Those originals must remain inspectable even when the seller explicitly overrides.

| Case | Exact input | Exact known-cost total | Exact unit result | Actual pure-function disposition |
|---|---:|---:|---:|---|
| Seller override |9.25000001×100|925.00000100|9.25000001|PARTIAL; ASSUMED; FREIGHT missing |
| Desktop new quote |14.0001×100|1400.01000000|14.00010000|PARTIAL; QUOTED; FREIGHT missing |
| Mobile new quote |15.0001×100|1500.01000000|15.00010000|PARTIAL; QUOTED; FREIGHT missing |
| Stale override |9.25000001×100|925.00000100|9.25000001|PARTIAL plus stale-input warning; original retained |
| UNKNOWN amount |NULL|0 included subtotal only|NULL|INSUFFICIENT; PRODUCT_COST and FREIGHT missing; zero subtotal is **not** known product cost |

Actual5-case source execution and complete synthetic snapshot arguments: `tmp/qa-vex014d-pg-evidence/decimal-check-1795156484403.json`. An independent scaled-integer BigInt oracle checks totals without floating-point arithmetic. This is pure calculator behavior, **not PostgreSQL or real-auth result evidence**. The prepared replay independently asserts API `exact_amounts` and SQL Numeric equality. Import preserves calculation provenance; taxes/freight/fees remain UNKNOWN rather than zero or commercial readiness.

## Actual preparation results

- Final exact Python→Node Chrome launch: **2 configurations PASS**, Chrome157.0.8103.78; desktop1440×1000, mobile390×844; keyboard focus observed. Desktop native touch=true is recorded, not incorrectly failed on this hybrid Windows host.
- Final source/build-bound proof: `tmp/qa-vex014d-pg-preflight/699470a6a9d40da8/preflight-proof.json`; application requests0, database operations0, browser closed. Earlier successful source versions090040a80f6f47a5 and730815a1607fcfb9 remain retained; they are stale after subsequent QA edits and not usable as the final proof.
- The final proof has `approval_reference:null`: **it cannot authorize or unlock provisioning**. After a new grant, a fresh matching-reference/source/build proof within one hour is required. References are correlation, not authority.
- New QA tests **21 PASS**, final XML `tmp/qa-vex014d-pg-evidence/unit-final2.xml`; full Node QA **263 PASS /0 fail/skip** (includes those21, not additive). Initial XML `unit-attempt-1.xml` retains19 pass/1 false-positive regex failure: `.env` mistakenly matched `os.environ`. The correction tests actual dotenv/config loaders and preserves the no-secret-key allowlist assertion. Earlier20-test passes remain historical, not final counts.
- Existing D actual-service/SQLite/calculator regressions **17 PASS**, `tmp/qa-vex014d-evidence/backend-1795156295378/report.json`.
- Preserved D offline actual Angular/SQLite browser **8 PASS**, four scoped axe scans0 violations/incomplete; `tmp/qa-vex014d-evidence/browser-1795156401853/report.json`. Auth/ambient APIs are **simulated**, not evidence for D-PG rows above. Owned fixture servers/backends exited and endpoints were absent.
- Focused Angular **18 PASS /2 files**. JS syntax, generated bootstrap/launcher/readback Python AST parse, Prettier and `git diff --check` PASS. Existing production build reused; no new production build/full Angular/backend-PG claim. Prior full596 Angular,42 router typing errors and two campaign lint warnings are preserved historical scope, not re-certified here.
- No new authenticated PostgreSQL browser screenshot, SQL readback, migration, concurrency, database absence or lifecycle cleanup PASS is claimed.

Final aggregate QA XML: `tmp/qa-vex014d-pg-evidence/all-node-final.xml` (263 tests,0 failures). Independent local record reconciliation: `tmp/qa-vex014d-pg-evidence/preparation-quality.json` verifies the current final preflight/source/build hashes, unchanged overlapping application/guard sources, original52 baseline hash and all referenced artifacts. This validation performs no SQL or lifecycle operation.

## Exact lifecycle authorization needed

Required new owner message, scoped independently of installation deployment:

> Approve exactly one fresh token-marked `vayujit_qa<16-hex>_test` database on the attested `vayujit-qa-postgres` instance `389b97d2-a4cd-4d9b-972e-6bb2bf5785eb`,127.0.0.1:55432, using `vayujit_qa_admin`, including starting only that exact attested container if stopped. Authorize current Alembic migrations, one synthetic owner/Product/opportunity/supplier/RFQ/quote graph, real-authenticated desktop/mobile Economics linkage tests, read-only independent PostgreSQL agreement and guarded deletion/absence/process/listener checks. Stop on cleanup blockage before recovery or any second database. No installation migration or live-provider action is included.

### Commands — ONLY after that fresh authorization

Keep all runtime commands in the same PowerShell session. No command below was executed during preparation except the standalone no-database preflight/tests.

```powershell
& .\scripts\qa-postgres.ps1 -Action Status
# If stopped: Start needs the exact-container permission above; never substitute another server.
& .\scripts\qa-postgres.ps1 -Action Environment  # protected loader; do not print environment/URLs
$env:QA_VEX014D_APPROVAL_REFERENCE = Read-Host 'Exact granted owner-message:vex014d-... reference'
$launch = (& node qa/vex014d-pg-preflight.mjs) | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or $launch.status -ne 'PASS') { throw 'STOP: PREFLIGHT NOT PASSED' }
$env:QA_VEX014D_PREFLIGHT_PROOF = Join-Path $launch.folder 'preflight-proof.json'
$lines = & node qa/vex014d-pg-controller.mjs
$controllerExit = $LASTEXITCODE
$records = @($lines | ForEach-Object { $_ | ConvertFrom-Json })
$ownedFolder = @($records | Where-Object { $_.folder })[0].folder
if (-not $ownedFolder) { throw 'STOP: NO VERIFIED OWNED LIFECYCLE FOLDER' }
if ($records[-1].cleanup -eq 'CLEANUP BLOCKED') { throw 'CLEANUP BLOCKED: PRESERVE EVIDENCE; NO RECOVERY OR SECOND DB' }
& node qa/vex014d-pg-resources.mjs $ownedFolder
if ($controllerExit -ne 0 -or $LASTEXITCODE -ne 0) { throw 'STOP: REPLAY OR INDEPENDENT CLEANUP NOT CERTIFIED' }
```

Execution order: attest signed private manifest/ACL/container/engine/loopback/role and server; exact-name/ownership/token/creation/OID lifecycle before creation; exclusive approval use; current Alembic migration and independent actual-head/marker check; normal synthetic fixture/API/browser replay; independent read-only SQL agreement; close owned clients/browser/proxy and runtime pools; existing signed non-FORCE drop; independent signed DROPPED/database absence/zero sessions; after controller exit independent PID/port checks. No deletion of unrelated resources, broad schema resets, raw SQL data manufacturing or historical lifecycle recovery.

## Assertions explicitly outside this package

1. Real D PostgreSQL execution is **pending fresh authorization**. Preparation alone closes none of D-PG-01…06/READBACK/CLEANUP.
2. Existing installation migration151/deployment and permanent-data backup/change approval: separately pending, not implied by a disposable migration. D requires no additional migration.
3. Reviewed SupplierProduct/SupplierCommercialTerm publication, offering identity/evidence promotion and end-to-end supplier-selection→Economics automation; manual comparison-ID transfer remains.
4. Non-identity unit/pack conversions, authoritative FX source/rate/date, freight/tax/customs/fees/extra charges, full landed-cost/economics/commercial readiness; no unknown input invented.
5. Quote deletion unsupported; tier/MOQ/unit/expired/empty-set matrices remain at their earlier A/B/C/D offline/persisted evidence scopes, not newly covered by this D PostgreSQL plan. The new incompatible negative is explicit currency mismatch. New-row8-decimal override is covered; zero override stays prior offline evidence only.
6. True foreign-owner login is not represented by adding a forbidden second owner. Current plan checks actual owner IDs, server-auth401 and scoped missing404; existing single-owner architecture/constraint remains. Cross-installation penetration testing is not a new PASS.
7. Mobile/desktop **keyboard UI logout** and its server-session invalidation acceptance: API logout/fresh-login is not that test. Ads502, timestamp attribution, lost historical precision and financial-history limitations remain unresolved.
8. Real-provider/source acquisition, approvals/contact/RFQs/publication/financial transactions, marketplace credentials/sandbox/production certification; no such action allowed. Proxy denial is not a full backend commercial-authorization audit.
9. Complete WCAG, Narrator speech, native zoom/manual contrast-applicability and original axe/manual findings: retained. New scoped scans do not replace them.
10. Server crash/power-loss, backup/restore or production rollout durability. PC-first backup certification remains PARKED.

Stop after preparation. Proposed next task is the one explicitly authorized lifecycle above, not additional feature implementation. Preserve the three handoffs, selected-goal/trust/logout fixes and original52 baseline.
