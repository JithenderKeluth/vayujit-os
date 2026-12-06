import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
test('mobile native button uses the same guarded handler as desktop; no new authority', async () => {
  const html = await fs.readFile('apps/web/src/app/app.component.html', 'utf8');
  const mobile = html.slice(html.indexOf('<details'), html.indexOf('</details>'));
  assert.match(mobile, /<summary>Application menu<\/summary>/);
  assert.match(
    mobile,
    /class="logout-button"[^>]*type="button"[^>]*\[disabled\]="loggingOut\(\)"[^>]*\(click\)="logout\(\)"/s,
  );
  assert.equal((html.match(/\(click\)="logout\(\)"/g) || []).length, 2);
});
test('logout recovery preserves existing auth finally-clear and avoids false server invalidation', async () => {
  const auth = await fs.readFile('apps/web/src/app/auth/auth.service.ts', 'utf8');
  assert.match(
    auth,
    /await this.request\('logout', \{\}\);\s*\} finally \{\s*this.user.set\(null\)/,
  );
  const shell = await fs.readFile('apps/web/src/app/app.component.ts', 'utf8');
  assert.match(shell, /if \(this.loggingOut\(\)\) return/);
  assert.match(shell, /server logout could not be confirmed/);
  assert.match(shell, /afterNextRender/);
});
test('mobile logout browser harness is owned offline, retains negative output and cleans only its server/browser', async () => {
  const code = await fs.readFile('qa/mobile-logout-offline.mjs', 'utf8');
  for (const s of [
    'OFFLINE_AUTH_AND_SERVER_SESSION_SIMULATED_NO_DATABASE',
    'NON_FIXTURE_ORIGIN',
    'server.close',
    'browser.close',
    'incomplete:',
    'tmp/qa-mobile-logout-evidence/',
    '[1440, 390, 700, 701]',
  ])
    assert.ok(code.includes(s), s);
  assert.doesNotMatch(code, /QA_DATABASE_ADMIN_URL|pg\.connect|disableRules|docker|route\.fulfill/);
  assert.ok(code.includes('fixture.base.state.signedIn).toBe(true)'));
});
test('backlog retains the 52-entry ledger and does not certify real session invalidation offline', async () => {
  const backlog = JSON.parse(await fs.readFile('docs/product-extension/backlog.json', 'utf8'));
  assert.equal(backlog.items.length, 52);
  const item = backlog.scoped_follow_ups.find((x) => x.id === 'GOAL-REPLAY-MOBILE-LOGOUT-UI');
  assert.match(item.status, /IMPLEMENTED_OFFLINE/);
  assert.match(item.status, /REAL_SESSION_INVALIDATION_NOT_VERIFIED/);
  assert.ok(item.acceptance.some((x) => x.includes('HTTP 204')));
  assert.ok(item.dependencies.some((x) => /fresh.*authorization/i.test(x)));
});
