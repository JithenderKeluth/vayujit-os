# First bounded package — selected-goal journey context

18 November 2026. **Pre-edit implementation plan.** Baseline `b7b7a77`, clean working tree; the three completed seller-handoff fixes are present and must remain unchanged. No AGENTS.md was found at the repository root or in the documentation/source inventory. Existing architecture is Angular → authenticated FastAPI modular monolith → PostgreSQL, with Electron shell and durable workers; public domain boundaries, owner/HUMAN approvals, unknowns and provenance remain authoritative.

## Finding: VEX-003 / VEX-050 share one root

Normal path: `/intelligence/research` links a saved goal A to `/intelligence/business-agent?goal_id=A`. Business Agent filters its goal card and plan/run by A. **First loss:** `CommerceJourneyContextComponent.load()` unconditionally calls `CommerceJourneyService.active()`; the backend `/commerce-journeys/active` chooses the newest owner goal B. The top panel can therefore suggest and confirm B while the page displays A. `CommerceNextActionComponent`, summary and Goal/Research stepper links also discard the action's goal identity when returning to Business Agent. A failed guidance read is silently converted into the empty/start-journey state.

Audit refinement before application edits: `openSavedGoal()` alone changes memory, but its actual normal-entry anchor already has the correct RouterLink/queryParams, and Business Agent subscribes to query changes. That suspected separate URL defect was **disproven by inspecting the caller**. Preserve that working path; do not add redundant navigation or treat the method in isolation as a finding.

The existing owner-scoped `GET /api/v1/commerce-journeys/{journey_id}` calls `project_journey(db, owner, journey_id)` and returns 404 for an inaccessible/missing goal. No new backend endpoint, data model, planner, authorization or persistence rule is needed. This is a high-frequency task/identity risk, not evidence of a cross-owner bypass or automatic commercial approval. VEX-014's legacy quote-comparability issue and VEX-051's known auth boundary remain separate work; no new critical financial/security execution defect is demonstrated here.

## Smallest correction, recorded before application edits

1. Add a typed `CommerceJourneyService.get(id)` wrapper for the existing scoped endpoint.
2. Make the shared context observe `goal_id`: explicit valid ID uses scoped get; absent ID retains normal active behavior; invalid/missing/denied/failed explicit scope renders loading/error/retry without substituting active/previous goal. Reject stale responses on scope change and stale confirmation responses. Confirmation continues through the existing HUMAN context-confirmation API only; never turns into a commercial approval.
3. Reuse the same small navigation-parameter helper in the summary, next-action and Goal/Research stepper components. For the existing Business Agent route only, carry the authoritative goal ID; do not reinterpret economics opportunity IDs or alter provider/approval routes.
4. Preserve the already correct saved-goal RouterLink/queryParams/subscription and prove that normal entry/reload still restores the same goal. No Business Agent parent edit is required for that path.
5. Add failing contract regressions first; then fix and rerun targeted Angular tests, normal-entry desktop/mobile keyboard/reload/error fixture scenarios, scoped axe and build/lint/type checks. Replay the three completed handoffs using the unchanged existing offline fixture.

No new progress percentage, completion predicate, readiness formula or provider mode will be invented. The backend's stage evidence/reasons remain the source; this correction ensures the seller sees the intended projection, not a second local authority.

## Verification and safety boundary

No fresh database lifecycle is authorized by the present request or research plan; the prior single-database authorization ended with verified deletion. **Do not start the persisted session runner, Docker or any database.** Use the existing production-Angular/loopback HTTP fixture pattern and owned headless browser only, with synthetic authentication/API state and no external egress. Distinguish URL restoration and fixture reload from PostgreSQL persistence.

Required scenarios: saved goal A while active/newer goal B exists; summary and next-action keyboard link retains A; scope switch A→B cannot show a delayed A response; explicit unavailable/invalid goal has no replacement/confirmation action; same-scope retry succeeds; failed active read is an error, not empty; no-goal state remains legitimate; opening a historical goal changes the URL; reload retains goal/constraints; confirmation targets only the displayed goal and cannot replace switched guidance. Use 1440×1000 and 390×844, Tab/Shift+Tab/Enter, genuine UI disclosures and affected axe checks. Exact backend-owner denial and saved-goal PostgreSQL/fresh-login proof for this changed path remain **BLOCKED pending fresh explicit QA authorization**.

For later persisted proof, request exactly one fresh signed/token-marked database on the already approved dedicated instance `389b97d2-a4cd-4d9b-972e-6bb2bf5785eb`, `127.0.0.1:55432`, role `vayujit_qa_admin`, `vayujit_qa<16-hex>_test`; attest before provisioning, Alembic head, two synthetic goals under one owner, DISABLED providers, real `/login`, independent read-only goal/context readback and guarded cleanup/independent absence. That plan is not exercised now, and no old lifecycle or recovery permission is reused.

Rollback is a targeted reverse patch of package-owned shared navigation/context only. The saved-goal URL implementation was not changed. Do not reset the worktree or revert completed Opportunity→Suppliers, Economics→Catalog or Catalog→Draft repairs. Do not touch auth contrast styles, backup work, permanent/golden data, providers or unrelated processes. Stop after this package, including if persistence remains blocked.

## Execution results

The plan above was recorded before application edits. The following is the completed bounded execution, not a replacement for that plan. Machine summary: [execution-evidence.json](execution-evidence.json).

### Reproduction and correction

- Before implementation, 12 selected-goal regressions produced **3 PASS / 9 FAIL**. They demonstrated explicit scope being ignored, wrong-goal confirmation, missing scoped links and failed reads becoming empty state.
- The retained pre-edit production bundle reproduced the mismatch at 1440×1000 and 390×844, **4/4 reproduction assertions**. Final contract-aligned evidence: [before report](../../tmp/qa-goal-context/evidence-before-1794944242185/report.json). Artifacts are local, not published evidence. Goal A's actual card was paired with active B guidance. The fixture has two synthetic draft goals; A targets AMAZON_IN, B FLIPKART_IN. The goal ID, not label similarity, defines identity.
- Added the existing protected GET wrapper, reactive explicit scope, loading/error/same-scope retry, request-version checks for delayed loads/confirmations, duplicate-click guard and response-identity validation. No active/previous goal is substituted on explicit failure. Shared summary/action/Goal/Research links now carry `goal_id` only for the existing Business Agent route; other entity IDs are not reinterpreted.
- Confirmation feedback remains visible after the button is legitimately removed. Existing context-confirmation authority is unchanged: **not a commercial approval**, no new execution permission, readiness predicate or provider action.
- One new lint issue in the HTTP test (`expect` inference) was fixed with the explicit Vitest import. A subsequent QA-only fixture refinement added the real `budget_amount`/constraints schema and eight draft-goal stages. That exposed an array-reference comparison error in the synthetic handler (**1 browser check passed / 1 failed**, retained); JSON-value comparison plus a JSON-roundtrip unit regression corrected it. No production behavior or assertion was weakened to pass that fixture error.

### Actual final results

| Check | Actual result / scope |
| --- | --- |
| Focused Angular journey/Business Agent | **39 PASS**, 7 files; includes 16 new scope/navigation/race/error/confirmation regressions and 2 new HTTP tests |
| Full Angular suite | **478 PASS**, 93 files, zero failures/skips; affected 39 rerun after test-import correction |
| Node QA self-tests | **188 PASS**, zero failures/skips; includes 6 new synthetic-fixture safety cases, rerun after JSON-roundtrip correction |
| Selected-goal browser | **16 PASS**, zero failures, Chrome **157.0.8103.78**, 1440×1000 and 390×844 |
| Affected guidance axe | 2 scans, **0 violations / 0 incomplete**; WCAG2A/AA and 2.1A/AA tags, no suppression; not manual WCAG certification |
| Existing integrated three-handoff replay | **54 PASS**; both widths, exact identities/destinations, reload/versioned fixture save, separate local/HUMAN/provider/publishing gates preserved |
| Integrated accessibility | 20 scans, 0 violations; **6 incomplete scan occurrences**, 4 retained manual-review entries for the two textareas across widths; no accessibility PASS inferred |
| Production build | PASS, initial bundle 426.32 kB; no budget warning emitted by these builds, historical warning/debt not declared resolved |
| Full Angular lint | PASS, **0 errors / 2 existing lifecycle-interface warnings** in campaign dialogs, unchanged |
| TypeScript app `--noEmit` | PASS; Node fixture/runner syntax and changed-file Prettier PASS |
| Audit integrity | 52 unique IDs, original acceptance strings all match source plan, authority/test/evidence paths exist; every next action has dependencies/criteria/effort-confidence (explicit unknown ranges where unresolved) |
| `git diff --check` | PASS; only informational LF/CRLF notices |
| PostgreSQL/fresh-login/real owner-denial test for this package | **BLOCKED — no fresh database lifecycle authority**. No migrations, database or Docker operation performed |

Browser scenarios use saved Research → Business Agent through actual RouterLinks; test-only sign-in is **simulated**, not real session certification. Summary, next-action, historical-goal and retry controls are exercised using focus, Shift+Tab, Tab and Enter at both widths. Tests cover reload, invalid and unavailable IDs, denied-fixture response, active-read error vs legitimate empty, delayed A after switching to B, exact confirmation target and in-memory reload. Confirmation race/duplicate/mismatch are covered by Angular tests. Backend owner denial was inspected in source and represented by a fixture 404, **not independently executed against PostgreSQL**.

The final fixture derives its eight-stage presentation from the existing draft-goal case, not a second runtime planner. The context uses supported confirmation fields and leaves supplier price unknown. It is an HTTP contract fixture, not a canonical evidence import. URL context restores from `goal_id`; confirmation/reload state lives in fixture memory. **No new PostgreSQL persistence proof is claimed.**

### Evidence and preservation

Repository-root local artifact paths (these are ignored QA artifacts, not committed files):

- `tmp/qa-goal-context/evidence-before-1794944242185/report.json` and `1440-wrong-guidance-before.png` / `390-wrong-guidance-before.png` — original bundle, mismatch reproduced.
- `tmp/qa-goal-context/evidence-after-1794944245851/report.json` — retained intermediate fixture array-comparison failure; not an application regression claim.
- `tmp/qa-goal-context/evidence-after-1794944330828/report.json` — final **16 PASS**, request/fixture-write records, owned-server/browser closure. Screenshots: `1440-scoped-guidance.png`, `390-scoped-guidance.png`, `1440-unavailable.png`, `390-unavailable.png`, `1440-final.png`, `390-final.png`. Desktop error and mobile guidance were visually inspected.
- `tmp/qa-handoff-offline/evidence-integrated-replay-1794944057130/report.json` — **54 PASS**, screenshots and unchanged axe uncertainty. Zero page/console/network errors or unhandled fixture routes in that replay.

Both new offline HTTP servers and browser were closed in `finally`; the integrated replay also reports both servers and browser stopped. New replay: no external-origin attempt and no page exceptions; only the explicit synthetic goal-context confirmation write (one per width). No normal app process was started/stopped and no unrelated resource was changed. This is owned offline-runtime cleanup, not a new database-absence certification.

SHA256 preservation of prior application fixes and fixture:

| File | SHA256 |
| --- | --- |
| `apps/web/src/app/intelligence/product-opportunity-workspace.component.ts` | `DE5CC6E284585D45207FE0CF3DA553B31C2FB5F710535B11D420C8396E2327BE` |
| `apps/web/src/app/intelligence/sourcing-economics-workspace.component.ts` | `BE592460B542D09DB1F16134054ECAFBF623F4855DE6B5A2AD11D48F8269370D` |
| `apps/web/src/app/catalog/catalog-workspace.component.ts` | `E215D20AAC14A450418CE3CB68D7D595B86C46B8AB7A1C6A6D2485476FEAEBF0` |
| `qa/seller-handoff-offline-fixture.mjs` | `650B15071BE9B1A6E5D745B49C9552A22C5027CDFF9762E05CF6B087326CAB11` |

The earlier 20 manual textarea measurements remain PASS in their exact text/state scope (14.798385782792908:1 normal, 10.635937697265398:1 selection). Original and newly repeated axe incompletes are retained separately; they are not overwritten by manual evidence. WP7B A inherited PASS / B NOT PASSED, login boundary 2.0857912059328765:1, pending speech/native zoom/applicability, Ads502, PostgreSQL timestamp attribution, financial-history and parked backup risks remain unchanged. No provider/live/publication certification is implied.

### Files and reproducible commands

Application: `commerce-journey-context.component.ts`, `commerce-journey.service.ts`, `commerce-action-context.ts`, `commerce-next-action.component.ts`, `commerce-journey-summary.component.ts`, `commerce-journey-stepper.component.ts` under `apps/web/src/app/`. Tests: `commerce-goal-context.spec.ts`, `commerce-journey.service.spec.ts`. QA: `qa/goal-context-fixture.mjs`, `qa/goal-context-offline.mjs`, `qa/unit/goal-context-fixture.test.mjs`. Documentation: the five files under `docs/product-extension/`. No backend/schema/package/lockfile or prior handoff source changes.

From repository-root Windows PowerShell, using the installed Node/npm:

```powershell
npm.cmd run test --workspace @vayujit/web -- --include='**/commerce-goal-context.spec.ts' --include='**/commerce-journey*.spec.ts' --include='**/commerce-next-action.component.spec.ts' --include='**/business-agent*.spec.ts'
npm.cmd run test --workspace @vayujit/web
npm.cmd run qa:unit
npm.cmd run build --workspace @vayujit/web -- --output-path C:/Users/jithe/Documents/vayujit-os/tmp/qa-goal-context/after
node.exe qa/goal-context-offline.mjs after
npm.cmd run build --workspace @vayujit/web -- --output-path C:/Users/jithe/Documents/vayujit-os/tmp/qa-handoff-offline/integrated-replay
node.exe qa/seller-handoff-offline.mjs integrated-replay
npm.cmd run lint --workspace @vayujit/web
node.exe node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.app.json
node.exe --check qa/goal-context-offline.mjs
node.exe --check qa/goal-context-fixture.mjs
git diff --check
```

The retained `before` build was generated **before** application edits. Do not rebuild it from current code and expect the defect assertions to pass; do not reset the checkout to reproduce history.

### Decision / next package

**R0 AUDIT COMPLETE / SELECTED-GOAL FIX VERIFIED OFFLINE / PERSISTED VERIFICATION BLOCKED.** Baseline VEX-003/050 dispositions remain DEFECT with an appended bounded-resolution record; neither is silently certified across every concurrent-edit or real-authenticated workflow. No application release/certification status is upgraded.

Recommend one targeted persisted two-goal reconstruction test next, using the exact authority and cleanup requirements above **only after fresh explicit QA lifecycle authorization**. Keep the confirmed auth-border remediation as a separate parallel release lane; do not start it here. Legacy quote comparability is the next distinct integrity fix after reproduction/contract mapping. Stop at this package.

### Subsequent authorized persisted replay — 18 November 2026

The later owner grant authorized exactly one new database. [Actual execution and limitations](selected-goal-persisted-replay.md#authorized-execution) and [structured results](selected-goal-persisted-replay-results.json) now satisfy the previously blocked scoped real-authentication/PostgreSQL proof: older goal identity, desktop/mobile reload and fresh login, persisted fields/confirmation, real 401/404 negatives, independent read-only baseline/final proof and guarded/independent cleanup. The failed initial QA logout-timing attempt is retained; the same-database continuation passed 11 groups without creating another owner, goal or database. Desktop keyboard logout passed; mobile API logout passed while its hidden UI control remains open. Broader VEX/concurrent-edit/accessibility/provider/release acceptance remains unclaimed. Original offline results above are historical and unchanged; backup stays parked. No further package is started.
