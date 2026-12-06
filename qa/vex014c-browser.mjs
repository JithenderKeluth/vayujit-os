// Actual Angular -> isolated production service/ORM SQLite adapter. Authentication is simulated.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import { makeFixture, ids } from './seller-handoff-offline-fixture.mjs';
import { contrastRatio, parseColor, measureTargets } from './wp7br1-contrast.mjs';
const expect = baseExpect.configure({ timeout: 15000 });
const root = path.resolve('tmp/qa-vex014c-build/browser');
await fs.access(path.join(root, 'index.html'));
const out = path.resolve(`tmp/qa-vex014c-evidence/browser-${Date.now()}`);
await fs.mkdir(out, { recursive: true });
const report = {
  scope:
    'ACTUAL_ANGULAR_IMMUTABLE_COMPARISON_SERVICE_AUDIT_SQLITE_MEMORY; AUTH_AND_NON_SOURCING_API_SIMULATED; NOT_POSTGRESQL',
  checks: [],
  axe: [],
  focus: [],
  external: [],
  page_errors: [],
  cleanup: [],
};
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
});
report.browser = browser.version();
const rfq = '00000000-0000-0000-0000-000000000003',
  reqId = '00000000-0000-0000-0000-000000000004';
const suppliers = ['00000000-0000-0000-0000-000000000015', '00000000-0000-0000-0000-000000000016'];
async function port() {
  const s = net.createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const n = s.address().port;
  await new Promise((r) => s.close(r));
  return n;
}
try {
  for (const width of [1440, 390]) {
    const backendPort = await port(),
      api = `http://127.0.0.1:${backendPort}`;
    const child = spawn(
      path.resolve('apps/api/.venv/Scripts/python.exe'),
      ['-I', path.resolve('qa/vex014c_backend_check.py'), '--serve', String(backendPort)],
      {
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'ignore'],
        env: {
          SystemRoot: process.env.SystemRoot,
          TEMP: process.env.TEMP,
          TMP: process.env.TMP,
          PYTHONNOUSERSITE: '1',
        },
      },
    );
    let server, context, p;
    const fixture = makeFixture();
    fixture.supplier.identity.supplier_ids = suppliers;
    const calls = [];
    let failNext = 0;
    try {
      let ready = false;
      for (let n = 0; n < 100; n++) {
        if (child.exitCode !== null) throw Error('OWNED_BACKEND_EXITED');
        try {
          const r = await fetch(api + '/fixture-ready');
          const b = await r.json();
          if (b.mode === 'SYNTHETIC_SQLITE_ONLY_NO_REAL_AUTH' && b.rfq_id === rfq) {
            ready = true;
            break;
          }
        } catch {}
        await new Promise((r) => setTimeout(r, 100));
      }
      if (!ready) throw Error('EXACT_SYNTHETIC_BACKEND_NOT_READY');
      server = http.createServer(async (req, res) => {
        try {
          const url = new URL(req.url, 'http://127.0.0.1');
          if (url.pathname.startsWith('/api/')) {
            const chunks = [];
            for await (const c of req) chunks.push(c);
            const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
            const v = url.pathname.replace('/api/v1', '');
            let result;
            calls.push({ method: req.method, path: url.pathname });
            if (fixture.state.signedIn) {
              if (
                (v === '/intelligence/sourcing/quotes' && ['GET', 'POST'].includes(req.method)) ||
                (v === `/intelligence/sourcing/rfqs/${rfq}/compare` && req.method === 'GET') ||
                (v === `/intelligence/sourcing/rfqs/${rfq}/comparisons` &&
                  ['GET', 'POST'].includes(req.method)) ||
                (/^\/intelligence\/sourcing\/comparison-snapshots\/[a-f0-9-]{36}$/.test(v) &&
                  req.method === 'GET')
              ) {
                if (failNext && req.method === 'POST') {
                  result = { status: failNext, body: { detail: 'SYNTHETIC bounded failure' } };
                  failNext = 0;
                } else {
                  const r = await fetch(api + url.pathname, {
                    method: req.method,
                    headers: { 'Content-Type': 'application/json' },
                    ...(req.method === 'POST' ? { body: JSON.stringify(body) } : {}),
                  });
                  result = { status: r.status, body: await r.json() };
                }
              } else if (v === '/intelligence/sourcing/overview') result = { body: {} };
              else if (v === '/intelligence/sourcing/requirements')
                result = {
                  body: {
                    items: [
                      {
                        id: reqId,
                        product_id: ids.product,
                        current_version: 1,
                        payload: { target_quantity: '100', target_unit: 'PIECE' },
                      },
                    ],
                  },
                };
              else if (v === '/intelligence/sourcing/rfqs')
                result = {
                  body: {
                    items: [
                      {
                        id: rfq,
                        requirement_id: reqId,
                        title: 'SYNTHETIC saved pricing',
                        version: 1,
                        dispatch_status: 'not_sent',
                      },
                    ],
                  },
                };
            }
            result ??= fixture.handle(req.method, url, body);
            res
              .writeHead(result.status || 200, {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-store',
                ...result.headers,
              })
              .end(JSON.stringify(result.body));
            return;
          }
          if (req.method !== 'GET') {
            res.writeHead(403).end();
            return;
          }
          const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
          if (file !== root && !file.startsWith(root + path.sep)) {
            res.writeHead(403).end();
            return;
          }
          const target = await fs
            .stat(file)
            .then((s) => (s.isFile() ? file : path.join(root, 'index.html')))
            .catch(() => path.join(root, 'index.html'));
          res
            .writeHead(200, {
              'Content-Type':
                {
                  '.html': 'text/html',
                  '.js': 'text/javascript',
                  '.css': 'text/css',
                  '.svg': 'image/svg+xml',
                  '.woff2': 'font/woff2',
                }[path.extname(target)] || 'application/octet-stream',
            })
            .end(await fs.readFile(target));
        } catch {
          res.writeHead(500).end();
        }
      });
      await new Promise((r) => server.listen(0, '127.0.0.1', r));
      const origin = `http://127.0.0.1:${server.address().port}`;
      context = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 1000 },
        isMobile: width === 390,
        hasTouch: width === 390,
        serviceWorkers: 'block',
      });
      await context.route('**/*', (r) =>
        new URL(r.request().url()).origin === origin
          ? r.continue()
          : (report.external.push('NON_FIXTURE_ORIGIN'), r.abort()),
      );
      await context.tracing.start({ screenshots: true, snapshots: true });
      p = await context.newPage();
      p.on('pageerror', (e) => report.page_errors.push(e.name));
      const route = `/intelligence/sourcing?opportunity_id=${ids.op}&supplier_id=${ids.supplier}&rfq_id=${rfq}`;
      async function check(name, fn) {
        try {
          await fn();
          report.checks.push({ width, name, status: 'PASS' });
        } catch (e) {
          report.checks.push({
            width,
            name,
            status: 'FAIL',
            error: String(e.message).slice(0, 900),
          });
          await p.screenshot({ path: path.join(out, `${width}-failure.png`), fullPage: true });
          throw e;
        }
      }
      async function key(el, key = 'Enter') {
        await expect(el).toBeEnabled();
        await el.focus();
        await expect(el).toBeFocused();
        await p.keyboard.press('Shift+Tab');
        await p.keyboard.press('Tab');
        await expect(el).toBeFocused();
        await p.keyboard.press(key);
      }
      const normalization = () =>
        p.getByRole('region', { name: 'Explicit recorded price normalization', exact: true });
      let emptyId, frozenId, frozenBody;
      const frozen = () => p.getByRole('region', { name: 'Frozen saved comparison', exact: true });
      async function review() {
        await key(p.getByRole('button', { name: 'Review quote comparability', exact: true }));
        await expect(normalization()).toBeVisible();
      }
      async function scan(name, selector) {
        await p.addScriptTag({
          path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
        });
        const a = await p.evaluate(async (selector) => {
          const r = await window.axe.run(selector, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          });
          return {
            violations: r.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              targets: v.nodes.map((n) => n.target),
            })),
            incomplete: r.incomplete.map((v) => ({
              id: v.id,
              targets: v.nodes.map((n) => n.target),
            })),
          };
        }, selector);
        report.axe.push({ width, name, ...a });
        expect(a.violations).toEqual([]);
      }
      async function submit() {
        await key(p.getByRole('button', { name: 'Record supplier quote', exact: true }));
      }
      await check('synthetic login exact Product/RFQ and empty comparison', async () => {
        await p.goto(origin + '/login?returnUrl=' + encodeURIComponent(route));
        await p.locator('#email').fill('offline@example.test');
        await p.locator('#password').fill('OfflineFixtureOnly!');
        await key(p.getByRole('button', { name: 'Sign in', exact: true }));
        await p.waitForURL('**/intelligence/sourcing?**');
        await expect(p.locator('[name="quote-supplier"] option')).toHaveCount(3);
        await review();
        await expect(normalization()).toContainText('BLOCKED');
        expect(new URL(p.url()).searchParams.get('rfq_id')).toBe(rfq);
      });
      await check('save an empty blocked result through normal workflow', async () => {
        await key(p.getByRole('button', { name: 'Save reviewed comparison', exact: true }));
        await expect(frozen()).toContainText('NO_QUOTES');
        const h = await fetch(
          api + '/api/v1/intelligence/sourcing/rfqs/' + rfq + '/comparisons',
        ).then((r) => r.json());
        expect(h.items).toHaveLength(1);
        emptyId = h.items[0].id;
      });
      await check(
        'normal form keyboard typed tiers save through actual Python service and SQLite',
        async () => {
          await p.locator('[name="quote-supplier"]').selectOption(suppliers[0]);
          await p.locator('[name="quote-reference"]').fill('SYNTHETIC UI A');
          await p.locator('[name="quote-price"]').fill('12.3456');
          await p.locator('[name="quote-moq"]').fill('50');
          await p
            .locator('[name="quote-valid-until"]')
            .fill(new Date(Date.now() + 86400000).toISOString());
          await key(p.locator('[name="explicit-terms"]'), 'Space');
          await expect(p.locator('[name="terms-source"]')).toBeVisible();
          await p.locator('[name="terms-unit"]').selectOption('PIECE');
          await p.locator('[name="terms-pack"]').fill('1');
          await p.locator('[name="terms-pricing"]').selectOption('TIERS');
          await p.locator('[name="tier-quantity-0"]').fill('100');
          await p.locator('[name="tier-amount-0"]').fill('10.1001');
          await key(p.getByRole('button', { name: 'Add quantity tier', exact: true }));
          await p.locator('[name="tier-quantity-1"]').fill('500');
          await p.locator('[name="tier-amount-1"]').fill('8.0000');
          await p.locator('[name="terms-freight"]').selectOption('EXCLUDED');
          await p.locator('[name="terms-incoterm"]').selectOption('EXW');
          await p.locator('[name="terms-delivery"]').fill('SYNTHETIC pickup A');
          await p.locator('[name="terms-lead"]').fill('5');
          await p
            .locator('[name="terms-source"]')
            .fill('SYNTHETIC original supplier quote evidence');
          await submit();
          await expect(p.locator('#quotes')).toContainText('SYNTHETIC UI A');
          await expect(p.locator('#quotes')).toContainText('v1');
          await p.locator('[name="terms-source"]').focus();
          const focus = await p.locator('[name="terms-source"]').evaluate((el) => {
            const s = getComputedStyle(el);
            return { outline: s.outlineColor, style: s.outlineStyle, width: s.outlineWidth };
          });
          report.focus.push({
            viewport: width,
            ...focus,
            ratio_against_white: contrastRatio(
              parseColor(focus.outline),
              parseColor('rgb(255,255,255)'),
            ),
          });
          expect(focus.style).toBe('solid');
          report.text_contrast ??= [];
          const measured = await measureTargets(
            { page: p, directory: out },
            ['[name="terms-source"]'],
            `${width}-typed-focus`,
          );
          report.text_contrast.push(...measured);
          expect(measured[0].status).toBe('PASS');
          await scan('typed quote entry', '#quotes');
          await p.locator('#quotes').screenshot({ path: path.join(out, `${width}-entry.png`) });
        },
      );
      await check('second supplier same-basis tie ordered only by recorded price', async () => {
        await p.locator('[name="quote-supplier"]').selectOption(suppliers[1]);
        await p.locator('[name="quote-reference"]').fill('SYNTHETIC UI B');
        await submit();
        await expect(p.locator('#quotes')).toContainText('SYNTHETIC UI B');
        await review();
        await expect(normalization()).toContainText('COMPARABLE_RECORDED_PRICE');
        await expect(normalization()).toContainText('10.1001 INR / PIECE');
        await expect(normalization()).toContainText('1010.01000000');
        await expect(normalization()).toContainText('Price rank 1');
        await expect(normalization()).toContainText('not a supplier selection');
        await scan('comparable recorded unit prices', '#comparison');
        await p
          .locator('#comparison')
          .screenshot({ path: path.join(out, `${width}-comparable.png`) });
      });
      await check(
        'save exact compatible projection, duplicate replay and frozen ties',
        async () => {
          const save = p.getByRole('button', { name: 'Save reviewed comparison', exact: true });
          await key(save);
          await expect(frozen()).toContainText('Saved comparison v2');
          await expect(frozen()).toContainText('Saved advisory price rank 1');
          const h = await fetch(
            api + '/api/v1/intelligence/sourcing/rfqs/' + rfq + '/comparisons',
          ).then((r) => r.json());
          frozenId = h.items[0].id;
          frozenBody = (
            await fetch(
              api + '/api/v1/intelligence/sourcing/comparison-snapshots/' + frozenId,
            ).then((r) => r.json())
          ).payload;
          await key(save);
          const again = await fetch(
            api + '/api/v1/intelligence/sourcing/rfqs/' + rfq + '/comparisons',
          ).then((r) => r.json());
          expect(again.items).toHaveLength(2);
          expect(again.items[0].id).toBe(frozenId);
          await key(p.getByRole('button', { name: 'Load saved comparison history', exact: true }));
          await key(p.getByRole('button', { name: 'Open saved version 1', exact: true }));
          await expect(frozen()).toContainText('NO_QUOTES');
          await expect(frozen()).toContainText('STALE');
          await key(p.getByRole('button', { name: 'Open saved version 2', exact: true }));
          await expect(frozen()).toContainText('COMPARABLE_RECORDED_PRICE');
          const original = frozen().getByText('Frozen quote SYNTHETIC UI A v1', { exact: true });
          await key(original);
          await p.keyboard.press('Tab');
          await expect(
            frozen().getByRole('region', {
              name: 'Frozen original evidence for SYNTHETIC UI A',
              exact: true,
            }),
          ).toBeFocused();
          await p.keyboard.press('ArrowRight');
          await scan('saved compatible snapshot', '#comparison');
          await p.locator('#comparison').screenshot({ path: path.join(out, width + '-saved.png') });
        },
      );
      await check(
        'same content after refresh replays one version, no duplicate record',
        async () => {
          await submit();
          const quotes = await fetch(api + '/api/v1/intelligence/sourcing/quotes').then((r) =>
            r.json(),
          );
          expect(quotes.items).toHaveLength(2);
          expect(quotes.items.every((r) => r.version === 1)).toBe(true);
        },
      );
      await check(
        'reload reads saved terms from SQLite new session, URL restores selected context',
        async () => {
          await p.reload();
          await review();
          await expect(normalization()).toContainText('COMPARABLE_RECORDED_PRICE');
          expect(new URL(p.url()).searchParams.get('opportunity_id')).toBe(ids.op);
          expect(new URL(p.url()).searchParams.get('rfq_id')).toBe(rfq);
          const saved = await fetch(api + '/api/v1/intelligence/sourcing/quotes').then((r) =>
            r.json(),
          );
          expect(saved.items[0].payload.recorded_commercial_terms_v1.original_unit_price).toBe(
            '12.3456',
          );
        },
      );
      await check(
        'reload then reopen the exact saved ID through history, not automatic latest fallback',
        async () => {
          await key(p.getByRole('button', { name: 'Load saved comparison history', exact: true }));
          await key(p.getByRole('button', { name: 'Open saved version 2', exact: true }));
          await expect(frozen()).toContainText(frozenId);
          const read = await fetch(
            api + '/api/v1/intelligence/sourcing/comparison-snapshots/' + frozenId,
          ).then((r) => r.json());
          expect(read.payload).toEqual(frozenBody);
        },
      );
      await check('incompatible quote revision has no price ordering or fallback', async () => {
        // Prepare a fresh explicit revision through the normal form, not fixture SQL.
        await p.locator('[name="quote-supplier"]').selectOption(suppliers[1]);
        await p.locator('[name="quote-reference"]').fill('SYNTHETIC UI B incompatible');
        await p.locator('[name="quote-price"]').fill('12.3456');
        await p.locator('[name="quote-moq"]').fill('50');
        await p
          .locator('[name="quote-valid-until"]')
          .fill(new Date(Date.now() + 86400000).toISOString());
        await key(p.locator('[name="explicit-terms"]'), 'Space');
        await p.locator('[name="terms-unit"]').selectOption('PACK');
        await p.locator('[name="terms-pack"]').fill('10');
        await p.locator('[name="terms-freight"]').selectOption('EXCLUDED');
        await p.locator('[name="terms-incoterm"]').selectOption('EXW');
        await p.locator('[name="terms-delivery"]').fill('SYNTHETIC pickup A');
        await p.locator('[name="terms-lead"]').fill('5');
        await p.locator('[name="terms-source"]').fill('SYNTHETIC quote incompatible pack');
        await submit();
        await review();
        await expect(normalization()).toContainText('missing explicit conversion');
        await expect(normalization()).toContainText('BLOCKED');
        await expect(
          normalization().getByRole('listitem').filter({ hasText: 'Price rank' }),
        ).toHaveCount(0);
        await scan('incompatible pack', '#comparison');
      });
      await check(
        'changed dependencies mark history stale; explicit recompute creates a new child record',
        async () => {
          await key(
            p.getByRole('button', { name: 'Refresh saved comparison freshness', exact: true }),
          );
          await expect(frozen()).toContainText('STALE');
          await expect(frozen()).toContainText('COMPARABLE_RECORDED_PRICE');
          await key(p.getByRole('button', { name: 'Recompute as a new comparison', exact: true }));
          await expect(
            p.getByRole('status').filter({ hasText: 'Fresh preview prepared' }),
          ).toBeVisible();
          await key(p.getByRole('button', { name: 'Save reviewed comparison', exact: true }));
          await expect(frozen()).toContainText('Saved comparison v3');
          await expect(frozen()).toContainText('BLOCKED');
          const h = await fetch(
            api + '/api/v1/intelligence/sourcing/rfqs/' + rfq + '/comparisons',
          ).then((r) => r.json());
          const child = await fetch(
            api + '/api/v1/intelligence/sourcing/comparison-snapshots/' + h.items[0].id,
          ).then((r) => r.json());
          expect(child.recompute_of).toBe(frozenId);
          expect(
            (
              await fetch(
                api + '/api/v1/intelligence/sourcing/comparison-snapshots/' + frozenId,
              ).then((r) => r.json())
            ).payload,
          ).toEqual(frozenBody);
          await scan('stale history and explicit child snapshot', '#comparison');
          await key(p.getByRole('button', { name: 'Load saved comparison history', exact: true }));
          await key(p.getByRole('button', { name: 'Open saved version 2', exact: true }));
          await expect(frozen()).toContainText('STALE');
          await expect(frozen()).toContainText('10.1001');
        },
      );
      await check(
        'second synthetic editor causes genuine stale-version rejection before refresh',
        async () => {
          await p.locator('[name="quote-reference"]').fill('SYNTHETIC user prepared stale');
          const peer = await fetch(api + '/api/v1/intelligence/sourcing/quotes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              rfq_id: rfq,
              supplier_id: suppliers[1],
              quote_reference: 'SYNTHETIC other editor',
              currency: 'INR',
              unit_price: '12.3456',
              moq: 50,
              valid_until: new Date(Date.now() + 86400000).toISOString(),
              expected_previous_version: 2,
              idempotency_key: 'synthetic-other-editor',
              commercial_terms: {
                unit: 'PIECE',
                pack_size: 1,
                pricing: 'FLAT',
                freight: 'EXCLUDED',
                incoterm: 'EXW',
                delivery_basis: 'SYNTHETIC pickup A',
                lead_time_days: 5,
                source_note: 'SYNTHETIC separate editor',
              },
            }),
          });
          expect(peer.status).toBe(201);
          await submit();
          await expect(p.locator('[role="alert"]').filter({ hasText: 'changed' })).toBeVisible();
          const saved = await fetch(api + '/api/v1/intelligence/sourcing/quotes').then((r) =>
            r.json(),
          );
          expect(
            saved.items.some((r) => r.quote_reference === 'SYNTHETIC user prepared stale'),
          ).toBe(false);
          await key(p.getByRole('button', { name: 'Refresh recorded quotes', exact: true }));
        },
      );
      await check(
        'expired new terms block price ordering without cheaper historical fallback',
        async () => {
          await p.locator('[name="quote-reference"]').fill('SYNTHETIC expired revision');
          await p.locator('[name="terms-unit"]').selectOption('PIECE');
          await p.locator('[name="terms-pack"]').fill('1');
          await p
            .locator('[name="quote-valid-until"]')
            .fill(new Date(Date.now() - 60000).toISOString());
          await submit();
          await expect(p.locator('#quotes')).toContainText('SYNTHETIC expired revision');
          await review();
          await expect(normalization()).toContainText('expired');
          await expect(normalization()).toContainText('BLOCKED');
          await scan('expired current terms', '#comparison');
        },
      );
      await check('cross-currency claims require authoritative FX and cannot rank', async () => {
        await p.locator('[name="quote-reference"]').fill('SYNTHETIC USD revision');
        await p.locator('[name="quote-currency"]').fill('USD');
        await p
          .locator('[name="quote-valid-until"]')
          .fill(new Date(Date.now() + 86400000).toISOString());
        await submit();
        await expect(p.locator('#quotes')).toContainText('SYNTHETIC USD revision');
        await review();
        await expect(normalization()).toContainText('rate, date and source');
        await expect(normalization()).toContainText('BLOCKED');
        await scan('cross-currency blocked', '#comparison');
      });
      await check('server 409 and 503 remain visible recovery, no fabricated result', async () => {
        for (const status of [409, 503]) {
          failNext = status;
          await submit();
          await expect(
            p
              .locator('[role="alert"]')
              .filter({ hasText: status === 409 ? 'changed' : 'could not be completed safely' }),
          ).toBeVisible();
        }
      });
      await check(
        'save failure keeps original action for idempotent retry; absent snapshot never substitutes history',
        async () => {
          failNext = 503;
          await key(p.getByRole('button', { name: 'Save reviewed comparison', exact: true }));
          await expect(
            p.getByRole('alert').filter({ hasText: 'not confirmed saved' }),
          ).toBeVisible();
          await key(p.getByRole('button', { name: 'Save reviewed comparison', exact: true }));
          await expect(frozen()).toContainText('Saved comparison v4');
          await p
            .locator('[name="saved-comparison-id"]')
            .fill('00000000-0000-0000-0000-000000009999');
          await key(p.getByRole('button', { name: 'Open saved comparison', exact: true }));
          await expect(
            p.getByRole('alert').filter({ hasText: 'That saved comparison is unavailable' }),
          ).toBeVisible();
          await expect(frozen()).toHaveCount(0);
        },
      );
      expect(report.external).toEqual([]);
      expect(report.page_errors).toEqual([]);
      report.checks.push({
        width,
        name: 'no provider or non-synthetic business execution',
        status: 'PASS',
      });
    } finally {
      if (context) {
        await context.tracing.stop({ path: path.join(out, `${width}-trace.zip`) });
        await context.close();
      }
      if (server) await new Promise((r) => server.close(r));
      if (child.exitCode === null) {
        const exit = once(child, 'exit');
        child.kill();
        await exit;
      }
      const probe = await fetch(api + '/fixture-ready')
        .then(() => true)
        .catch(() => false);
      report.cleanup.push({
        width,
        fixture_server_stopped: !server?.listening,
        owned_backend_exited: child.exitCode !== null || child.signalCode !== null,
        backend_endpoint_absent: !probe,
      });
    }
  }
  report.status = 'PASS_BOUNDED_SQLITE_ADAPTER';
} catch (e) {
  report.status = 'FAIL';
  report.failure = String(e.message).slice(0, 900);
  process.exitCode = 1;
} finally {
  await browser.close();
  report.browser_closed = true;
  report.passed = report.checks.filter((c) => c.status === 'PASS').length;
  report.failed = report.checks.filter((c) => c.status === 'FAIL').length;
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({ out, status: report.status, passed: report.passed, failed: report.failed }),
  );
}
