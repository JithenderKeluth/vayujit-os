// Actual Angular and production quote/comparison/Economics ORM services. Simulated auth; SQLite only.
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import { makeFixture, ids } from './seller-handoff-offline-fixture.mjs';
const expect = baseExpect.configure({ timeout: 12000 });
const root = path.resolve('tmp/qa-vex014d-build/browser'),
  out = path.resolve(`tmp/qa-vex014d-evidence/browser-${Date.now()}`);
await fs.access(path.join(root, 'index.html'));
await fs.mkdir(out, { recursive: true });
const report = {
  scope: 'ACTUAL_ANGULAR_SQLITE_ORM_SERVICES; SIMULATED_AUTH_AND_AMBIENT_APIS; NOT_POSTGRESQL',
  checks: [],
  axe: [],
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
      ['-I', path.resolve('qa/vex014d_backend_check.py'), '--serve', String(backendPort)],
      {
        windowsHide: true,
        stdio: 'ignore',
        env: {
          SystemRoot: process.env.SystemRoot,
          TEMP: process.env.TEMP,
          TMP: process.env.TMP,
          PYTHONNOUSERSITE: '1',
        },
      },
    );
    let server, context, page, meta;
    let failNext = 0;
    const calls = [],
      fixture = makeFixture();
    try {
      for (let i = 0; i < 100; i++) {
        if (child.exitCode !== null) throw Error('OWNED_BACKEND_EXITED');
        try {
          meta = await fetch(api + '/__qa/linkage').then((r) => r.json());
          if (meta.product === ids.product) break;
        } catch {}
        await new Promise((r) => setTimeout(r, 100));
      }
      if (!meta?.context) throw Error('EXACT_FIXTURE_NOT_READY');
      fixture.supplier.identity.supplier_ids = [meta.source_supplier];
      server = http.createServer(async (req, res) => {
        try {
          const url = new URL(req.url, 'http://127.0.0.1');
          if (url.pathname.startsWith('/api/')) {
            const chunks = [];
            for await (const c of req) chunks.push(c);
            const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
            const v = url.pathname.replace('/api/v1', '');
            let result;
            calls.push({ method: req.method, path: v, ...(req.method === 'POST' ? { body } : {}) });
            const allowed =
              (v.startsWith('/intelligence/sourcing-economics/contexts/') &&
                req.method === 'GET') ||
              (v === '/intelligence/sourcing-economics/quotes' && req.method === 'POST') ||
              (v.startsWith('/intelligence/sourcing-economics/snapshots') &&
                ['GET', 'POST'].includes(req.method)) ||
              (v.startsWith('/intelligence/sourcing/comparison-snapshots/') &&
                req.method === 'GET');
            if (fixture.state.signedIn && allowed) {
              if (failNext && req.method === 'POST') {
                result = { status: failNext, body: { detail: 'SYNTHETIC transient failure' } };
                failNext = 0;
              } else {
                const r = await fetch(api + url.pathname + url.search, {
                  method: req.method,
                  headers: { 'Content-Type': 'application/json' },
                  ...(req.method === 'POST' ? { body: JSON.stringify(body) } : {}),
                });
                result = { status: r.status, body: await r.json() };
              }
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
          if (!file.startsWith(root + path.sep) && file !== root) {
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
          : (report.external.push('BLOCKED_NON_FIXTURE_ORIGIN'), r.abort()),
      );
      await context.tracing.start({ screenshots: true, snapshots: true });
      page = await context.newPage();
      page.on('pageerror', (e) => report.page_errors.push(e.name));
      const route = `/intelligence/sourcing-economics?opportunity_id=${ids.op}&supplier_id=${ids.supplier}&economic_context_id=${meta.context}`;
      const panel = () =>
        page.getByRole('region', { name: 'Recorded quote terms for Economics', exact: true });
      async function key(el, key = 'Enter') {
        await expect(el).toBeEnabled();
        await el.focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(el).toBeFocused();
        await page.keyboard.press(key);
      }
      async function check(name, fn) {
        try {
          await fn();
          report.checks.push({ width, name, status: 'PASS' });
        } catch (e) {
          report.checks.push({
            width,
            name,
            status: 'FAIL',
            error: String(e.message).slice(0, 1400),
          });
          await page.screenshot({ path: path.join(out, `${width}-failure.png`), fullPage: true });
          throw e;
        }
      }
      async function load() {
        await key(
          panel().getByRole('button', { name: 'Load / refresh input linkage', exact: true }),
        );
        await expect(
          panel().getByText('Linkage has not been checked.', { exact: false }),
        ).toHaveCount(0);
      }
      async function review(id) {
        await panel().locator('[name="economic-comparison-id"]').fill(id);
        await key(panel().getByRole('button', { name: 'Review recorded source', exact: true }));
        await expect(panel().locator('[name="economic-source-quote"]')).toBeVisible();
      }
      async function save() {
        await key(
          panel().getByRole('button', { name: 'Record linked economic input', exact: true }),
        );
      }
      async function scan(name) {
        await page.addScriptTag({
          path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
        });
        const r = await page.evaluate(async () => {
          const a = await window.axe.run('app-recorded-quote-input', {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          });
          return {
            violations: a.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              targets: v.nodes.map((n) => n.target),
            })),
            incomplete: a.incomplete.map((v) => ({
              id: v.id,
              targets: v.nodes.map((n) => n.target),
            })),
          };
        });
        report.axe.push({ width, name, ...r });
        expect(r.violations).toEqual([]);
        await page.screenshot({ path: path.join(out, `${width}-${name}.png`), fullPage: true });
      }
      const apiJson = async (v, body) => {
        const r = await fetch(api + v, {
          ...(body
            ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
              }
            : {}),
        });
        const b = await r.json();
        expect(r.ok).toBe(true);
        return b;
      };
      let firstInput, oldSnapshot;
      await check(
        'normal Economics entry; exact Product/supplier; keyboard explicit import and override',
        async () => {
          await page.goto(origin + '/login?returnUrl=' + encodeURIComponent(route));
          await page.locator('#email').fill('offline@example.test');
          await page.locator('#password').fill('OfflineFixtureOnly!');
          await key(page.getByRole('button', { name: 'Sign in', exact: true }));
          await expect(panel()).toBeVisible();
          expect(new URL(page.url()).searchParams.get('economic_context_id')).toBe(meta.context);
          await load();
          await review(meta.comparison);
          await panel().locator('[name="economic-source-quote"]').selectOption(meta.quote);
          await panel().locator('[name="economic-price-override"]').fill('9.25');
          await panel()
            .locator('[name="economic-override-reason"]')
            .fill('SYNTHETIC seller planning override');
          await key(panel().locator('[name="confirm-recorded-input"]'), 'Space');
          failNext = 503;
          await save();
          await expect(panel().getByRole('alert')).toContainText('Retry the same action');
          await save();
          await expect(panel().getByRole('status')).toContainText('Linked input saved');
          const posts = calls.filter((c) => c.path === '/intelligence/sourcing-economics/quotes');
          expect(posts.at(-1).body.idempotency_key).toBe(posts.at(-2).body.idempotency_key);
          const d = await apiJson(
            `/api/v1/intelligence/sourcing-economics/contexts/${meta.context}`,
          );
          firstInput = d.quotes[0].id;
          expect(String(d.quotes[0].unit_price)).toBe('9.25');
          expect(d.quotes[0].metadata_json.recorded_quote_link_v1.override.value).toBe('9.25');
          expect(d.quotes[0].metadata_json.recorded_quote_link_v1.quote_id).toBe(meta.quote);
          expect(d.context.product_id).toBe(meta.product);
          expect(d.context.canonical_supplier_id).toBe(meta.supplier);
          await key(
            panel().getByText('Original lineage and seller override for ' + firstInput, {
              exact: true,
            }),
          );
          await expect(
            panel().getByRole('region', { name: 'Input lineage ' + firstInput }),
          ).toContainText('synthetic:unverified');
          await scan('linked-input');
        },
      );
      await check(
        'freeze original snapshot; reload exact context and inspect retained source/override',
        async () => {
          await key(
            page.getByRole('button', { name: 'Freeze immutable input snapshot', exact: true }),
          );
          await expect(page.getByText(/Snapshot 1 saved/)).toBeVisible();
          oldSnapshot = (
            await apiJson(
              `/api/v1/intelligence/sourcing-economics/snapshots?context_id=${meta.context}`,
              {},
            )
          ).snapshot;
          await page.reload();
          await expect(panel()).toBeVisible();
          await load();
          await expect(panel()).toContainText('9.25');
          await expect(panel()).toContainText('CURRENT');
          expect(new URL(page.url()).searchParams.get('supplier_id')).toBe(ids.supplier);
        },
      );
      await check(
        'quote edit marks source stale; explicit recompute and input replacement preserve history',
        async () => {
          const quotes = await apiJson('/api/v1/intelligence/sourcing/quotes');
          const q = quotes.items.find((r) => r.id === meta.quote);
          const revised = await apiJson('/api/v1/intelligence/sourcing/quotes', {
            rfq_id: meta.rfq,
            supplier_id: meta.source_supplier,
            quote_reference: 'SYNTHETIC revised source',
            unit_price: '14',
            currency: 'INR',
            moq: q.moq,
            incoterm: q.incoterm,
            lead_time_days: q.lead_time_days,
            quote_date: q.quote_date,
            valid_until: q.valid_until,
            evidence_refs: q.evidence_refs,
            commercial_terms: {
              ...q.payload.recorded_commercial_terms_v1.terms,
              pricing: 'FLAT',
              price_tiers: [],
            },
            idempotency_key: 'browser-revision',
            expected_previous_version: 1,
          });
          await load();
          await expect(panel()).toContainText('STALE');
          await expect(panel()).toContainText('explicitly replace');
          const latest = await apiJson(`/api/v1/intelligence/sourcing/rfqs/${meta.rfq}/compare`);
          const fresh = await apiJson(
            `/api/v1/intelligence/sourcing/rfqs/${meta.rfq}/comparisons`,
            {
              product_id: meta.product,
              expected_rfq_version: 1,
              expected_evaluation_fingerprint: latest.evaluation_fingerprint,
              idempotency_key: 'browser-recompute',
              recompute_of: meta.comparison,
            },
          );
          await review(fresh.id);
          await panel().locator('[name="economic-source-quote"]').selectOption(revised.id);
          await panel().locator('[name="economic-replace-input"]').selectOption(firstInput);
          await key(panel().locator('[name="confirm-recorded-input"]'), 'Space');
          await save();
          await expect(panel().getByRole('status')).toContainText('Linked input saved');
          const d = await apiJson(
            `/api/v1/intelligence/sourcing-economics/contexts/${meta.context}`,
          );
          expect(d.quotes).toHaveLength(1);
          expect(d.quote_history).toHaveLength(2);
          expect(d.quotes[0].metadata_json.recorded_quote_link_v1.quote_version).toBe(2);
          expect(String(d.quotes[0].unit_price)).toBe('14');
          expect(
            (await apiJson(`/api/v1/intelligence/sourcing-economics/snapshots/${oldSnapshot.id}`))
              .snapshot.payload,
          ).toEqual(oldSnapshot.payload);
          await scan('refreshed-history');
        },
      );
      await check(
        'missing reference never substitutes; approval and cost uncertainty stay distinct',
        async () => {
          await panel()
            .locator('[name="economic-comparison-id"]')
            .fill('00000000-0000-0000-0000-000000009999');
          await key(panel().getByRole('button', { name: 'Review recorded source', exact: true }));
          await expect(panel().getByRole('alert')).toContainText('no alternative');
          await expect(
            panel().getByRole('button', { name: 'Record linked economic input', exact: true }),
          ).toHaveCount(0);
          await expect(panel()).toContainText('not supplier selection');
          await expect(panel()).toContainText('Freight, tax and other costs remain separate');
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          ).toBe(true);
          expect(report.external).toEqual([]);
          expect(report.page_errors).toEqual([]);
        },
      );
    } finally {
      if (context) {
        await context.tracing.stop({ path: path.join(out, `${width}-trace.zip`) });
        await context.close();
      }
      if (server) await new Promise((r) => server.close(r));
      if (child.exitCode === null) {
        const done = once(child, 'exit');
        child.kill();
        await done;
      }
      report.cleanup.push({
        width,
        owned_backend_exited: child.exitCode !== null || child.signalCode !== null,
        fixture_server_stopped: !server?.listening,
        backend_endpoint_absent: !(await fetch(api + '/__qa/linkage')
          .then(() => true)
          .catch(() => false)),
      });
    }
  }
  report.status = 'PASS_BOUNDED_OFFLINE';
} catch (e) {
  report.status = 'FAIL';
  report.failure = String(e.message).slice(0, 1800);
  process.exitCode = 1;
} finally {
  await browser.close();
  report.browser_closed = true;
  report.passed = report.checks.filter((r) => r.status === 'PASS').length;
  report.failed = report.checks.filter((r) => r.status === 'FAIL').length;
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({ out, status: report.status, passed: report.passed, failed: report.failed }),
  );
}
