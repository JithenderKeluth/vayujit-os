import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { contrastRatio } from '../wp7br1-contrast.mjs';
test('A1 changes exactly one auth-local input declaration and no auth behavior', async () => {
  const source = await fs.readFile('apps/web/src/app/auth/auth-page.component.ts', 'utf8');
  assert.match(
    source,
    /      input \{\s*width: 100%;\s*max-width: 100%;\s*border-color: var\(--vj-color-muted\);\s*\}/,
  );
  const reverted = source.replace(/        border-color: var\(--vj-color-muted\);\r?\n/, '');
  const pre = JSON.parse(await fs.readFile('tmp/qa-wp7br5/preflight.json', 'utf8'));
  assert.equal(
    crypto.createHash('sha256').update(reverted).digest('hex'),
    pre.preserved_sources['apps/web/src/app/auth/auth-page.component.ts'],
  );
});
test('existing auth boundary token clears 3:1 on its actual default light surface; original border fails', () => {
  assert.ok(contrastRatio([80, 107, 116], [255, 255, 255]) >= 3);
  assert.ok(contrastRatio([155, 185, 189], [255, 255, 255]) < 3);
  assert.ok(contrastRatio([7, 84, 98], [255, 255, 255]) >= 3);
});
test('browser runner uses only offline synthetic APIs and preserves genuine missing/error/delayed assertions', async () => {
  const source = await fs.readFile('qa/auth-boundary-offline.mjs', 'utf8');
  for (const word of [
    'NON_FIXTURE_ORIGIN',
    'OFFLINE_SYNTHETIC_AUTH_AND_PERSISTENCE_NO_DATABASE',
    'tmp/qa-auth-boundary-evidence/',
    'server.close',
    'browser.close',
    'incomplete:',
  ]) {
    assert.ok(source.includes(word), word);
  }
  assert.ok(source.includes("loginOutcome = 'delayed'"));
  assert.doesNotMatch(
    source,
    /QA_DATABASE_ADMIN_URL|pg\.connect|disableRules|route\.fulfill|Stop-Process|docker/,
  );
});
test('original 52-entry audit baseline and acceptance remain byte-canonically unchanged', async () => {
  const b = JSON.parse(await fs.readFile('docs/product-extension/backlog.json', 'utf8'));
  assert.equal(b.items.length, 52);
  assert.equal(
    crypto.createHash('sha256').update(JSON.stringify(b.items)).digest('hex'),
    '73cf8755f1df7e54f977b9e7af485d11808104554310c902623d56d91b0a1909',
  );
  assert.equal(b.items.find((x) => x.id === 'VEX-014').status, 'DEFECT');
  assert.equal(b.items.find((x) => x.id === 'VEX-051').status, 'DEFECT');
});
