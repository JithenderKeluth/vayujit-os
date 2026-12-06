# Mobile keyboard logout — bounded implementation

## Finding and plan — recorded before application edits

Finding `GOAL-REPLAY-MOBILE-LOGOUT-UI`: `AppComponent` renders its sole logout button inside `aside`, while the existing <=700px media rule hides that sidebar. The native `details.mobile-menu` exposes navigation but no logout. The existing canonical flow is `AppComponent.logout` → `AuthService.logout` → credentialed `POST /auth/logout`. `AuthService` clears `user` in `finally`, including a failed request, and propagates the failure. The current component navigates only after success, so a failure can leave the old protected component rendered without its authenticated shell and produce an unhandled rejection. The auth guard already requires a user and preserves an allowed return URL; no new guard or session authority is needed.

Plan:

1. Add a native named `Log out` button inside the existing mobile disclosure, using the same handler, style and session termination. Existing mutually exclusive responsive containers prevent duplicate reachable controls. Preserve native disclosure semantics, existing Escape → summary focus and navigation → main focus.
2. Add one shared in-flight guard to the existing handler/buttons. Preserve `AuthService`'s local clear-on-failure contract. Catch a failed logout, state that only local sign-in was cleared and server termination is unconfirmed using the existing authentication error signal, and navigate to sign-in in either outcome. Move focus to its email field after navigation. Never claim failed-request server invalidation; do not modify AuthService's contract.
3. Add Angular tests over actual service HTTP handling and shell behavior, then exercise the actual compiled Angular application with the existing synthetic offline fixture, adding only simulated logout success/failure at that fixture boundary. Verify Enter/Space, Tab/Shift+Tab, summary opening/Escape/native dismissal, navigation focus, duplicate suppression, sign-in focus, protected-route redirects, fresh sign-in identity and <=700/701px boundary. Scan the affected shell/menu with unmodified axe.
4. Run focused/full Angular, Node QA, build, changed-file lint/format/type/syntax/diff checks and preservation regressions. Record simulated authentication/session outcomes separately from actual server invalidation. No database, protected configuration, real provider, process interruption or Docker operation. Existing backend, approval, handoff, selected-goal, trust-copy and parked backup authorities remain unchanged.

Acceptance scope: offline UI/local-session behavior can close this frontend defect; the backlog's real HTTP session-invalidation criterion remains **NOT VERIFIED by this package** unless separately authorized integration evidence exists for this exact new UI path. Previous real API-only mobile logout is historical, not a current UI integration PASS.

## Implementation result

**IMPLEMENTED / OFFLINE UI VERIFIED; REAL SERVER-SESSION INVALIDATION NOT VERIFIED FOR THE NEW UI PATH.** No new database lifecycle authorization was available or used.

The mobile `Log out` button is immediately after the native disclosure summary, before the navigation links, so a seller can open Application menu and press Tab once to reach it. It reuses the desktop `.logout-button` style and `AppComponent.logout`; no new CSS, custom menu roles, auth model, endpoint or session authority was added. At <=700px the sidebar remains hidden; at >=701px the mobile disclosure remains hidden. Exactly one logout button is exposed in the accessible tree when the appropriate container is open. Closed mobile disclosures do not expose their contents.

The handler's shared `loggingOut` guard disables both controls and rejects duplicate submissions while awaiting the existing `AuthService.logout`. Successful logout clears local user state through that unchanged service, clears the active brand through the existing shell effect and reaches `/login`. Focus moves to Email using Angular `afterNextRender`, after the authenticated shell/outlet has been replaced. Existing Escape-to-summary and route-change-to-main behavior remains intact.

On HTTP/network failure, the service's pre-existing `finally` still clears local user state and rejects the request. The shell now catches that rejection, reaches sign-in, and presents a safe alert: “Local sign-in was cleared, but server logout could not be confirmed. Check the local API connection before signing in again.” Raw server output is not rendered. This does **not** claim cookie deletion or server revocation. The offline negative test deliberately keeps its simulated server session alive: the client guard rejects protected in-app navigation after failure, but a full reload can restore a session which the server still accepts. This limitation of a failed request is explicit, not weakened or hidden.

## Actual checks

| Check | Final actual result / scope |
| --- | --- |
| Focused Angular logout/authentication | **31 PASS**, 5 files; includes 9 new shell/service/guard tests. Credentialed canonical POST, success, duplicate/delayed action, HTTP 500/401/network failure, local clear, focus, disclosure behavior and exact return URL |
| Full Angular, after final test cleanup | **529 PASS**, 95 files, zero failures/skips; includes existing handoff, selected-goal and trust-presentation tests |
| Node QA self-tests | **214 PASS**, zero failures/skips; 4 new static QA safety/backlog tests. These are not server runtime verification |
| Actual compiled Angular in Chrome 157.0.8103.78, owned offline HTTP fixture | **28 PASS**, 7 groups at each width 1440, 390, 700 and 701; heights 1000 desktop / 844 mobile |
| Applicable axe scans | **12 scans, 0 violations; 2 color-contrast incomplete occurrences** on existing off-screen desktop sidebar brand/navigation text (1440/701). The logout button is not among those incomplete targets. No rules disabled or nodes excluded to force a pass |
| Keyboard focus | Tab/Shift+Tab, Enter and Space; mobile summary opening, Escape returns summary focus, route navigation closes disclosure and focuses main; logout reaches focused Email; no duplicate reachable logout controls at responsive boundary |
| Rendered logout focus outline | All four widths: solid **3px**, `rgb(224,154,54)` on adjacent `rgb(18,43,51)`, **6.2329162725:1**, exceeding the scoped SC 1.4.11 3:1 threshold. Existing shared sRGB relative-luminance calculation; no opacity on these measured solid backgrounds. This is not complete focus/WCAG conformance |
| Three-handoff preservation browser replay | **54 PASS**, desktop/mobile, 20 axe scans / 0 violations. Original 6 incomplete scan occurrences / 4 manual-review entries remain; exact product/destination, local readiness/HUMAN/provider/publication separation preserved |
| Production builds | PASS, final initial bundle **426.91 kB**, no budget warning emitted |
| Full lint / changed-file lint | PASS: full 0 errors / 2 existing campaign lifecycle-interface warnings; changed TypeScript 0 errors/warnings |
| TypeScript app noEmit, changed-file Prettier, Node syntax, JSON validation, git diff check | PASS |
| Real server session invalidation / new PostgreSQL verification | **NOT EXECUTED / NOT VERIFIED**; no lifecycle authorization and no database operations in this package |

Browser assertions await the simulated response and completed UI transition before asserting sign-in. Success returns fixture 204 followed by fixture `auth/me` 401; protected full navigation redirects to `/login?returnUrl=<exact older-goal route>`. Fresh synthetic UI login and reload restore the exact older goal while the newer goal exists. Failure returns fixture 503, clears client state and reports unconfirmed server termination; it does not fabricate 401 server invalidation. Delayed retry sends only one POST and does not redirect before completion. Zero page exceptions, external-origin attempts or fixture goal/business mutations occurred. All four owned servers and browser were closed in `finally`; no existing development process or Docker resource was controlled.

### Iterations retained honestly

The first focused run had 11 passes / 2 failures: a real post-navigation focus timing issue and a test that incorrectly expected same-URL navigation to rerun the guest guard. Focus now waits for Angular rendering; the test follows the real login-service plus intended-route contract. The next focused run had 10 passes / 3 failures because failure-path tests asserted focus before the render callback; they now wait for fixture stability without removing the focus assertion. Final focused/full results above passed. Lint initially found 4 errors in new test mocks/types, corrected without rule suppression. Two Node QA runs had 213 passes / 1 failure because the new literal wording assertion did not match “Fresh explicit lifecycle authorization”; the final test checks that unchanged authorization requirement and all 214 passed. No application safety assertion or accessibility threshold was relaxed.

## Evidence and reproducible commands

- Accepted browser report: `tmp/qa-mobile-logout-evidence/run-1794976120438/report.json`; four `*-trace.zip` files and per-width focus-context, sign-in and failed-logout screenshots. Authentication, persistence and server sessions here are **SIMULATED**.
- Earlier successful browser run: `tmp/qa-mobile-logout-evidence/run-1794975974658/report.json` (28 PASS). The final run adds corrected viewport labels, uncropped focus-context screenshots and measured focus contrast; no production-code change between these runs.
- Handoff replay: `tmp/qa-handoff-offline/evidence-integrated-replay-1794976234532/report.json` (54 PASS). Simulated authentication/persistence remain explicit.
- `390-logout-focus-context.png` was visually inspected: the existing dark mobile menu, first-position logout and gold focus outline are visible without horizontal overflow. Automated checks establish the measured viewport/focus behavior; this is not Narrator or native zoom verification.

From repository root with existing dependencies, Windows PowerShell:

```powershell
npm.cmd run test --workspace @vayujit/web -- --include='**/mobile-logout.spec.ts' --include='**/app.component.spec.ts' --include='**/auth*.spec.ts'
npm.cmd run test --workspace @vayujit/web
npm.cmd run qa:unit
npm.cmd run build --workspace @vayujit/web -- --output-path C:/Users/jithe/Documents/vayujit-os/tmp/qa-mobile-logout-build
node.exe qa/mobile-logout-offline.mjs
npm.cmd run build --workspace @vayujit/web -- --output-path C:/Users/jithe/Documents/vayujit-os/tmp/qa-handoff-offline/integrated-replay
node.exe qa/seller-handoff-offline.mjs integrated-replay
npm.cmd run lint --workspace @vayujit/web
node.exe node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.app.json
node.exe --check qa/mobile-logout-offline.mjs
git diff --check
```

The browser runner defaults to no external egress and serves only generated application assets and its in-memory synthetic API. It does not load protected configuration or proxy a real server. Evidence is outside the generated build directory so rebuild cleanup cannot delete it.

## Files and architecture impact

- Application: `apps/web/src/app/app.component.html`, `apps/web/src/app/app.component.ts` only. Native mobile button, shared in-flight/recovery handling and render-aware focus. `AuthService`, auth guards, login page, CSS, backend and approval authorities are unchanged.
- Tests: new `apps/web/src/app/mobile-logout.spec.ts`, `qa/mobile-logout-offline.mjs`, `qa/unit/mobile-logout.test.mjs`; update `qa/unit/research-trust-copy.test.mjs` to preserve its **historical** mobile exclusion while checking the new package's explicit integration limitation (not asserting the old current status forever).
- Records: this report, `mobile-keyboard-logout-results.json`, scoped mobile entry in `backlog.json` and appended roadmap note. Original 52 VEX acceptance strings and historical copy/persisted-replay reports are not rewritten.

The three original handoff sources/fixture retain their SHA256 values in `first-package.md`. AuthService SHA256 remains `DE4B37789252CD8FFD0319DCCF2A3F4BC7B29A7A02914CC4F3D7EC36F9F2691B`; app CSS remains `EE04CAFE0C4C96033220C7C8D6EF80BE85A51F5A381CBC15F96C82FE68C9F44C`. Selected-goal/trust application files are unedited by this package. No domain, database, approval, monetary/UNKNOWN or provider semantics changed.

## Remaining acceptance and stop

`GOAL-REPLAY-MOBILE-LOGOUT-UI` is **IMPLEMENTED_OFFLINE / REAL_SESSION_INVALIDATION_NOT_VERIFIED**, not an unconditional full acceptance PASS. The discoverable mobile UI, keyboard, client-state, recovery and protected-navigation checks passed offline. The exact new UI → real server 204 → fresh unauthorized request → fresh sign-in criterion still requires applicable authorized isolated integration verification. Historical desktop keyboard/mobile API-only evidence does not close that new-UI integration criterion; no completed database grant is reused. No new database is needed or proposed automatically here.

Existing login-border defect, WP7B Gate A inherited PASS / Gate B NOT PASSED, outstanding speech/native zoom/manual applicability, original axe incompletes and two measured Catalog textarea passes remain. Historical Ads 502, PostgreSQL timestamp attribution, financial-history and unsupported live-provider risks remain; PC-first backup certification is **PARKED**. No full application/accessibility/production certification upgrade. No permanent/golden changes, provider calls, unrelated resource changes, branches, commits or pushes. **Stop after this package.**
