# Research trust copy — bounded implementation

18 November 2026. **Pre-edit state-to-copy table and plan.** Existing selected-goal/handoff changes and the completed `2f2fd2dbded15fcf` replay are preserved. That one-database authorization is consumed; this package uses non-database QA only. No Python/backend file, normal app process, database, provider or backup operation is needed.

## Authority trace and first misleading boundary

`BusinessAgentGoal.provenance.mode` → `commerce_journey.py:project_journey` reads recorded mode (or configured fallback) and classifies it as LOCAL_FIXTURE / LIVE_READ_ONLY / UNKNOWN → `CommerceJourney.trust` → `CommerceJourneyContextComponent.trustLabel`. The classifier collapses DISABLED and SANDBOX to UNKNOWN. The old UI then incorrectly asserts “Provider mode is not recorded for this goal yet.” UNKNOWN at this projection is **not** proof that the goal lacks provenance, that execution is enabled, or that evidence is absent.

Separately, `GET /api/v1/intelligence/external/policy` reports the **current configuration**: mode, status, kill switches, enabled flags and credential metadata. Business Agent already loads it and renders `researchTrustLabel`. `_policy_status` only represents DISABLED, READY, BLOCKED_BY_EXTERNAL_CREDENTIALS and BLOCKED_BY_CONFIGURATION; READY is a configuration result, not an actual connection/execution test. `_guard` independently checks emergency stop, mode, enabled flags and operation-specific controls. Credential presence is not a successful authentication/connection probe. `provider_preflight` has an UNAVAILABLE status elsewhere; it is **not** supplied by this policy boundary, so do not invent a provider-outage claim here.

**Smallest correction:** reuse the existing policy and journey models as separate presentation scopes. Derive copy from structured fields, not arbitrary `trust.label` text. Keep the journey's UNKNOWN value unknown and explain the projection limit; show DISABLED accurately from the already loaded current policy. Do not reconstruct hidden historical mode from current settings, relabel UNKNOWN as DISABLED, add a new trust/execution authority or change backend projection/state semantics. A lossless historical-mode API expansion is not required for this copy fix and is not claimed.

## State-to-copy table — recorded before application edits

All current-configuration messages explicitly avoid claiming provider connection, verified evidence or a completed operation. Local readiness, HUMAN review and marketplace authorization/publication retain their separate existing authorities and UI states.

| Input / authoritative scope | Intended seller-facing meaning / copy | Must not imply |
| --- | --- | --- |
| Current policy mode DISABLED, status DISABLED | “Current research configuration: external research execution is disabled. Saved evidence, if any, still needs source and freshness review.” | No evidence exists; stored evidence is deleted; all internal work is disabled |
| Current DISABLED with contradictory READY/status | Disabled remains explicit; report conflicting configuration for review | READY overrides DISABLED |
| Current LOCAL_FIXTURE or legacy LOCAL_DETERMINISTIC | “Local demo data - not live market evidence.” Mode is synthetic/local only | Real provider connection, supplier verification or authorization |
| Current SANDBOX | Sandbox/test configuration; not live production evidence or provider certification | Official provider sandbox acceptance |
| Current LIVE_READ_ONLY + external kill switch true | External research is stopped by that switch | Configured READY permits execution |
| Current LIVE_READ_ONLY + provider kill switch true | Read-only **search** is stopped; page fetching has separate controls | That switch proves all page fetches unavailable |
| Current LIVE_READ_ONLY + invalid credential metadata | Report invalid metadata and review credentials | A successful connection/valid token |
| Current LIVE_READ_ONLY + BLOCKED_BY_EXTERNAL_CREDENTIALS | Research blocked pending credential configuration | All saved evidence unavailable or wrong |
| Current LIVE_READ_ONLY + BLOCKED_BY_CONFIGURATION | Research blocked by configuration | Commercial/HUMAN approval is the missing prerequisite |
| Current LIVE_READ_ONLY + READY but credentials absent or search disabled | Explicit inconsistent configuration, no success inference | READY wins over contradictory fields |
| Current LIVE_READ_ONLY + missing required switch/credential/enabled metadata | Configuration details unavailable; do not infer permission or connectivity | Missing booleans equal false, connected or safe-to-execute |
| Current LIVE_READ_ONLY + complete READY metadata | Configuration **reports** ready; fetching enabled/disabled described separately, source approval still applies | Connected provider, fetched evidence, completed research or publishing permission |
| Current missing/unrecognized mode or status / policy read failure | Current configuration/status unavailable or unrecognized; no outcome inferred | Provider is down, account disconnected, expired token or no saved evidence |
| Recorded journey LOCAL_FIXTURE / LOCAL_DETERMINISTIC | Local/demo context recorded, not live market evidence; not current execution status | A currently live connected provider |
| Recorded journey LIVE_READ_ONLY | Live read-only mode recorded; results/source/freshness still require review | Current permission, provider connection or verified evidence |
| Recorded journey DISABLED / SANDBOX, when supplied by an existing/legacy response | Describe only the recorded disabled/test context, not current configuration | A current execution rule or certified sandbox |
| Recorded journey UNKNOWN, missing trust/mode, or unsupported mode, even with a success-like label | “The journey projection does not identify the recorded research mode.” Evidence availability/verification is not established by that omission | The goal never recorded a mode; unknown is disabled/live; arbitrary label upgrades structured state |
| Journey unavailable/read failure | Keep existing explicit unavailable/error/retry, no different goal/empty result substituted | Empty installation, permission to select another goal automatically |
| Recorded live/local context plus currently disabled policy | Show both scopes without erasing history: recorded context and currently disabled execution | Snapshot provenance is current configuration or evidence suddenly becomes verified/unavailable |

## Implementation and verification plan

Source-review refinement during validation: the projection may use **current settings as fallback**, so even a known journey classification does not prove historical provenance or an executed run. The initial table's “recorded context” shorthand is therefore rendered as **“Journey research context / classification”** in the final UI; it explicitly does not identify when research ran. The UNKNOWN message describes the projection's limit, never absence of a stored goal mode. This is a wording correction based on the existing source, not a new origin flag or inferred history.

1. Add one shared pure presentation helper over existing `CommerceJourney.trust` and `ExternalResearchPolicy` types. No new state model, network request, calculation, approval or connection check.
2. Delegate both existing Business Agent policy copy and shared journey recorded-context copy to it. Display an explicit current-configuration-unavailable message on failed policy read; display a recorded-context-unknown message for missing journey trust. Preserve navigation, query params, confirmation controls and all readiness values.
3. Add deterministic Angular tests for every represented mode/status, contradictory fields, missing metadata, misleading labels and independent scopes. Add a production-Angular offline fixture replay at 1440×1000 and 390×844 with real rendered copy/axe, keyboard links/reload/error states and no external egress. Authentication/persistence in that browser suite remain simulated.
4. Replay the existing selected-goal and three downstream handoff checks; run full Angular, Node QA, build/lint/TypeScript/format/diff checks proportionate to the frontend-only change. No new database lifecycle or real provider execution is authorized.
5. Register `GOAL-REPLAY-MOBILE-LOGOUT-UI` separately in the backlog with exact reproduction and objective closure criteria. **Do not implement it.** Preserve the 52 original VEX acceptance strings/status baseline, prior persisted proof, two manual textarea passes and original axe/manual risks.

## Execution results

**TRUST COPY CORRECTED / OFFLINE PRESENTATION VERIFIED.** The table and plan above were recorded before application edits. This is a frontend-only copy correction over existing state models, not a new provider/permission/readiness authority. No database lifecycle was requested or executed, and no prior lifecycle permission was reused.

### Implemented correction

- `shared/research-trust-presentation.ts` has two pure presentation functions: `journeyResearchContextCopy` and `researchConfigurationCopy`. They reuse existing DTO types and return text only. No boolean eligibility, data mutation, network call or new domain state is introduced.
- `CommerceJourneyContextComponent` now describes the **journey classification**, including missing/unknown trust, without claiming the goal never recorded a mode. Structured mode is authoritative for this presentation; contradictory or success-like `trust.label` prose cannot upgrade it. The helper does not guess whether classification came from stored provenance, candidate evidence or settings fallback.
- Business Agent's current-policy message delegates to the same shared module and has `role="status"`. DISABLED means external research execution is disabled, not that saved evidence is absent/deleted. LIVE_READ_ONLY/READY is a reported configuration state, not provider connectivity, verified evidence or a completed run. Credential/configuration blockers, kill switches, missing/contradictory flags and local/test modes receive conservative scoped copy.
- The surrounding UI explicitly says local readiness, HUMAN review and marketplace publishing authorization are separate. Existing readiness values, stages, route parameters, action targets and confirmation controls are unchanged. The shared goal loading/request-version/confirmation logic and the three handoff implementations were not edited.

Final DISABLED example: “Current research configuration: external research execution is disabled. Saved evidence, if any, still needs source and freshness review.” Final UNKNOWN example: “Journey research context: the journey projection does not identify the research mode. This does not establish whether saved evidence is available or verified.” A known live classification likewise does not assert when a run happened. This replaces the old false “not recorded for this goal yet” assertion without converting UNKNOWN to DISABLED.

### Actual checks

| Check | Actual final result |
| --- | --- |
| Retained pre-change production build reproduction | **2 PASS** reproduction assertions, one per width: UNKNOWN incorrectly described as unrecorded despite DISABLED policy |
| Focused Angular presentation/goal/Business Agent run | **80 PASS**, 7 files; includes **42 new** presentation/rendering tests. Final wording also rerun in the full suite |
| Full Angular | **520 PASS**, 94 files, zero failures/skips |
| Node QA | **210 PASS**, zero failures/skips, including 7 new copy-matrix/safety/backlog/evidence-retention tests |
| Final desktop/mobile state matrix | **54 PASS**: 26 state cases plus reload per width, 1440×1000 and 390×844, Chrome **157.0.8103.78** |
| Changed-area axe | **52 scans, 0 violations / 0 incomplete**; original WCAG2A/AA and 2.1A/AA tags, no rules disabled or nodes removed |
| Final selected-goal regression | **16 PASS**, same-scope links/reload/error/confirmation/race behavior, fixture persistence explicitly simulated |
| Final three-handoff regression | **54 PASS**, exact product/destination and separate local/HUMAN/provider/publication gates preserved |
| Integrated handoff axe | 20 scans, 0 violations; **6 incomplete scan occurrences / 4 manual-review entries** retained, not converted to accessibility PASS |
| Production builds | PASS; final initial bundle 426.32 kB. No new budget warning emitted; historical bundle/debt findings not globally closed |
| Full Angular lint | PASS, 0 errors / 2 existing campaign lifecycle-interface warnings |
| Final changed-file ESLint | PASS, 0 errors/warnings |
| Final TypeScript app `--noEmit`, Node syntax, changed-code Prettier, `git diff --check` | PASS |
| New PostgreSQL/real-auth/live-provider verification for this copy package | **NOT EXECUTED**, not required by the current non-database scope and not authorized as a new lifecycle |

The final matrix covers DISABLED, LOCAL_FIXTURE, SANDBOX and LIVE_READ_ONLY, legacy LOCAL_DETERMINISTIC, known/unknown/missing journey classifications, misleading label text, killed/credential-blocked/config-blocked/ready policies, absent booleans/status/mode, contradictory READY inputs, an unavailable policy read and unavailable journey. Negative fixtures are defensive contract tests, not claims that production emits all combinations. UNAVAILABLE is not silently promoted into an actual provider outage at a policy boundary that does not represent it. Known metadata never establishes actual connectivity or token expiry.

Rendered checks use normal saved-research links, native focus/Shift+Tab/Tab/Enter, same-goal navigation and reload. Readiness remains UNKNOWN, missing price remains null in fixtures, and confirmation controls do not become approvals. Zero fixture goal mutations, page exceptions or external-origin attempts occurred in the copy matrix. Both owned loopback servers and browser closed in `finally`. Authentication and persistence are **SIMULATED** in these offline runs; earlier real-auth/PostgreSQL proof remains historical, not rerun.

### Evidence and visual review

Repository-root local artifacts:

- `tmp/qa-trust-copy-evidence/evidence-before-1794974801720/report.json` and both `*-before.png`: defect reproduced against the retained pre-change persisted-replay build, served only by the offline fixture (not by a database). This is the recaptured old-build reproduction, not a claim of a new pre-edit execution timestamp.
- `tmp/qa-trust-copy-evidence/evidence-after-1794974805728/report.json`: accepted final 54 checks / 52 scans. Each width/state has `*-context.png` and `*-policy.png`; examples include `390-disabled-unknown-context.png`, `390-disabled-unknown-policy.png`, `390-recorded-live-current-disabled-context.png`, `1440-policy-read-unavailable-policy.png` and `390-journey-read-unavailable-context.png`.
- `tmp/qa-goal-context/evidence-after-1794974257147/report.json`: final selected-goal regression.
- `tmp/qa-handoff-offline/evidence-integrated-replay-1794974257135/report.json`: final preserved-handoff regression, including original unmodified axe incompletes.

Source review identified that the initial candidate's “recorded context” could overstate historical origin when settings fallback was used. Wording was refined to classification and the final tests/builds/replays above rerun. A final artifact audit then found that Angular build cleanup had deleted this package's early reproduction and intermediate candidate artifacts because the runner placed evidence below the build output directory. Those original artifacts are not claimed as retained. The runner now writes to the separate sibling `tmp/qa-trust-copy-evidence`; a regression test protects that separation. The old-build reproduction and final-copy matrix were both executed again, yielding the accepted artifacts above. No historical persisted-replay or handoff evidence was affected, and no missing artifact was manufactured. No failed application test was suppressed or threshold reduced.

The mobile DISABLED policy and final UNKNOWN-classification screenshots were visually inspected for wrapping, visibility and viewport fit; the live-classification/currently-disabled pair was also inspected. Keyboard focus/activation and scoped axe were tested, **not** actual Narrator announcements, native zoom or a new manual non-text-focus contrast certification. Existing focus/applicability/manual gates are carried forward, not declared PASS from screenshots.

### Files changed in this package

Application: `apps/web/src/app/shared/research-trust-presentation.ts`, `apps/web/src/app/commerce-journey-context.component.ts`, `apps/web/src/app/intelligence/business-agent-workspace.component.ts`.

Tests/QA: `apps/web/src/app/shared/research-trust-presentation.spec.ts`, `qa/research-trust-cases.mjs`, `qa/research-trust-offline.mjs`, `qa/unit/research-trust-copy.test.mjs`.

Documentation: this report, `research-trust-copy-results.json`, scoped follow-ups in `backlog.json`, a roadmap execution note and a pointer from the historical selected-goal replay result. The 52 original VEX acceptance criteria and baseline dispositions remain unchanged. No backend, migration, auth service/app-shell/mobile stylesheet, provider, package/lockfile or backup file was changed.

Preservation: the original Opportunity, Economics, Catalog and offline handoff fixture hashes still match `first-package.md`. Existing source references for scope: `commerce_journey.py` SHA256 `C99D6F85BCE5594DA14C4A4023EEDAD092DFD791BE1DEE6AE59172EFBCB2EDD4`, `external_router.py` `EA9059EFDAEF7AD7451FEB7B1F4C12F17D8FC2C20EBFF9507E1951340D70468A`; both unchanged. App shell/mobile logout code remains unchanged: HTML `54D126D52825FE96C0FCB421AD1C331C1F5E8E0EEA3ADF30A0BECBDF92D49292`, CSS `EE04CAFE0C4C96033220C7C8D6EF80BE85A51F5A381CBC15F96C82FE68C9F44C`.

### Reproduction commands

From the repository root in Windows PowerShell, with existing local dependencies:

```powershell
npm.cmd run test --workspace @vayujit/web -- --include='**/research-trust-presentation.spec.ts' --include='**/commerce-goal-context.spec.ts' --include='**/commerce-journey*.spec.ts' --include='**/business-agent-workspace.component.spec.ts'
npm.cmd run test --workspace @vayujit/web
npm.cmd run qa:unit
npm.cmd run build --workspace @vayujit/web -- --output-path C:/Users/jithe/Documents/vayujit-os/tmp/qa-trust-copy
node.exe qa/research-trust-offline.mjs after
npm.cmd run build --workspace @vayujit/web -- --output-path C:/Users/jithe/Documents/vayujit-os/tmp/qa-goal-context/after
node.exe qa/goal-context-offline.mjs after
npm.cmd run build --workspace @vayujit/web -- --output-path C:/Users/jithe/Documents/vayujit-os/tmp/qa-handoff-offline/integrated-replay
node.exe qa/seller-handoff-offline.mjs integrated-replay
npm.cmd run lint --workspace @vayujit/web
node.exe node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.app.json
node.exe --check qa/research-trust-offline.mjs
git diff --check
```

The `before` runner intentionally uses the retained pre-change bundle at `tmp/qa-persisted-goal-guidance-build/browser`; it is **offline only**, not a request to start that database profile. Do not rebuild that historical bundle from final code and expect the old defect assertion to pass.

### Backlog and limits / stop

`GOAL-REPLAY-TRUST-COPY`: **RESOLVED_OFFLINE_PRESENTATION** within this scope. The existing API still does not identify the origin of every journey classification; the UI deliberately does not invent origin/history. A future lossless historical-mode contract is a separate requirement, not silently implemented or certified here. Actual provider connectivity/expiry/execution outcomes cannot be proven by configuration flags or this offline suite.

`GOAL-REPLAY-MOBILE-LOGOUT-UI`: **OPEN — FOLLOWING PACKAGE, NOT IMPLEMENTED**, with exact route/API/source, 390×844 reproduction, real prior API-only vs desktop keyboard evidence, dependencies/estimate and objective keyboard/focus/204→401/fresh-login/error criteria in `backlog.json`. No mobile logout source was touched and no UI logout PASS was claimed.

WP7B Gate A inherited PASS / B NOT PASSED, essential login-border defect, outstanding speech/native zoom/manual applicability, the two Catalog text-contrast passes and original axe uncertainty, historical Ads502/PostgreSQL timestamp/financial-history risks and parked backup certification remain. No full application, manual WCAG, fresh real-auth/PostgreSQL or live-provider certification is added. No permanent/golden data, protected configuration, unrelated process or Docker resource was changed; no branches, commits or pushes. **Stop after this copy package.**
