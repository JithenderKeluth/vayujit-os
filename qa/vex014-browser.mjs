// Actual Angular + generated Python projection fixtures. Auth/persistence are simulated.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import { makeFixture, ids } from './seller-handoff-offline-fixture.mjs';
import { contrastRatio, parseColor } from './wp7br1-contrast.mjs';
const expect = baseExpect.configure({ timeout: 15000 });
const input = path.resolve(process.argv[2] || '');
if (
  !input.startsWith(path.resolve('tmp/qa-vex014-evidence') + path.sep) ||
  path.basename(input) !== 'report.json'
)
  throw Error('EXACT_GENERATED_BACKEND_REPORT_REQUIRED');
const source = JSON.parse(await fs.readFile(input, 'utf8'));
if (source.failures || source.errors || source.app_config_or_database_imported !== false)
  throw Error('PASS_ISOLATED_BACKEND_REPORT_REQUIRED');
for (const [file, hash] of Object.entries(source.source_sha256))
  if (
    crypto
      .createHash('sha256')
      .update(await fs.readFile(file))
      .digest('hex') !== hash
  )
    throw Error('PROJECTION_FIXTURES_STALE');
const cases = JSON.parse(await fs.readFile(source.fixture_file, 'utf8'));
const root = path.resolve('tmp/qa-vex014-build/browser');
await fs.access(path.join(root, 'index.html'));
const out = path.resolve(`tmp/qa-vex014-evidence/browser-${Date.now()}`);
await fs.mkdir(out, { recursive: true });
const report = {
  scope: 'ACTUAL_ANGULAR_GENERATED_PROJECTION_FIXTURES_AUTH_AND_PERSISTENCE_SIMULATED_NO_DATABASE',
  backend_report: path.relative(process.cwd(), input),
  checks: [],
  axe: [],
  focus: [],
  external: [],
  page_errors: [],
  viewports: [],
};
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
});
report.browser = browser.version();
try {
  for (const width of [1440, 390]) {
    const base = makeFixture(),
      requests = [];
    base.supplier.identity.supplier_ids = cases.incomplete.rows.map((r) => r.supplier_id);
    const rfq = cases.incomplete.rfq_id,
      other = cases.other_rfq.rfq_id,
      req = 'synthetic-requirement';
    let state = 'incomplete',
      release;
    const server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        if (url.pathname.startsWith('/api/')) {
          const chunks = [];
          for await (const d of req) chunks.push(d);
          const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
          requests.push({ method: req.method, path: url.pathname });
          let r;
          const p = url.pathname.replace('/api/v1', '');
          if (
            base.state.signedIn &&
            req.method === 'GET' &&
            p.startsWith('/intelligence/sourcing/')
          ) {
            if (p.endsWith('/overview')) r = { body: {} };
            else if (p.endsWith('/requirements'))
              r = {
                body: {
                  items: [
                    {
                      id: 'synthetic-requirement',
                      product_id: ids.product,
                      current_version: 1,
                      status: 'draft',
                    },
                  ],
                },
              };
            else if (p.endsWith('/rfqs'))
              r = {
                body: {
                  items: [
                    {
                      id: rfq,
                      requirement_id: 'synthetic-requirement',
                      title: 'SYNTHETIC pricing A',
                      version: 1,
                      dispatch_status: 'not_sent',
                    },
                    {
                      id: other,
                      requirement_id: 'synthetic-requirement',
                      title: 'SYNTHETIC pricing B',
                      version: 1,
                      dispatch_status: 'not_sent',
                    },
                  ],
                },
              };
            else if (p.endsWith('/quotes'))
              r = {
                body: {
                  items: cases.incomplete.rows.map((row) => ({
                    ...row.original,
                    id: row.quote_id,
                    rfq_id: rfq,
                    supplier_id: row.supplier_id,
                  })),
                },
              };
            else if (p.endsWith('/compare')) {
              const requested = p.split('/').at(-2),
                captured = state;
              if (captured === 'delayed')
                await new Promise((resolve) => {
                  release = resolve;
                });
              r =
                captured === 'error'
                  ? { status: 503, body: { detail: 'Synthetic unavailable' } }
                  : captured === 'owner404'
                    ? { status: 404, body: { detail: 'Synthetic unavailable' } }
                    : captured === 'old'
                      ? { body: { comparable: true, status: 'comparable', quotes: [] } }
                      : {
                          body:
                            requested === other
                              ? cases.other_rfq
                              : cases[captured === 'delayed' ? 'incomplete' : captured],
                        };
            }
          }
          if (!r && p === '/intelligence/sourcing-economics/contexts' && req.method === 'GET')
            r = { body: { contexts: [] } };
          r ??= base.handle(req.method, url, body);
          res
            .writeHead(r.status || 200, {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
              ...r.headers,
            })
            .end(JSON.stringify(r.body));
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
            'Cache-Control': 'no-store',
          })
          .end(await fs.readFile(target));
      } catch {
        res.writeHead(500).end();
      }
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const context = await browser.newContext({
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
    const p = await context.newPage();
    p.on('pageerror', (e) => report.page_errors.push(e.name));
    const route = `/intelligence/sourcing?opportunity_id=${ids.op}&supplier_id=${ids.supplier}&rfq_id=${rfq}`,
      button = p.getByRole('button', { name: 'Review quote comparability', exact: true }),
      panel = p.getByRole('region', { name: 'Quote comparability result', exact: true });
    async function check(name, fn) {
      try {
        await fn();
        report.checks.push({ width, name, status: 'PASS' });
      } catch (e) {
        report.checks.push({ width, name, status: 'FAIL', error: e.message.slice(0, 900) });
        await p.screenshot({ path: path.join(out, `${width}-failure.png`), fullPage: true });
        throw e;
      }
    }
    async function key(el) {
      await el.focus();
      await expect(el).toBeFocused();
      await p.keyboard.press('Shift+Tab');
      await p.keyboard.press('Tab');
      await expect(el).toBeFocused();
      await p.keyboard.press('Enter');
    }
    async function scan(name) {
      await p.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
      const a = await p.evaluate(async () => {
        const r = await window.axe.run('#comparison', {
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
      });
      report.axe.push({ width, name, ...a });
      expect(a.violations).toEqual([]);
    }
    try {
      await check('normal login and exact selected Product/RFQ entry', async () => {
        await p.goto(origin + '/login?returnUrl=' + encodeURIComponent(route));
        await p.locator('#email').fill('offline@example.test');
        await p.locator('#password').fill('OfflineFixtureOnly!');
        await key(p.getByRole('button', { name: 'Sign in', exact: true }));
        await expect(p).toHaveURL(origin + route);
        await expect(p.locator('select[name=saved-rfq]')).toHaveValue(rfq);
        await expect(p.locator('.context-banner')).toContainText(base.product.name);
      });
      for (const name of ['incomplete', 'incompatible', 'expired', 'empty', 'precision'])
        await check(name + ' specific projection and keyboard read', async () => {
          state = name;
          await key(button);
          await expect(panel).toContainText(cases[name].status);
          await expect(panel).toContainText('No normalized price or conversion');
          if (name === 'precision') await expect(panel).toContainText('12345678901234.5678');
          if (name === 'expired') await expect(panel).toContainText('EXPIRED');
          if (name === 'incompatible') await expect(panel).toContainText('Currencies differ');
          if (name === 'incomplete') {
            await expect(panel).toContainText('Applicable price tier');
            await expect(panel).toContainText('Unit / pack / conversion');
            const disclosure = panel
              .getByText('Original recorded quote and evidence (unverified)', { exact: true })
              .first();
            await key(disclosure);
            await expect(panel.locator('pre').first()).toContainText('synthetic:manual-unverified');
            await p.keyboard.press('Tab');
            await expect(panel.locator('pre').first()).toBeFocused();
            await p.keyboard.press('ArrowRight');
          }
          await button.focus();
          await p.keyboard.press('Shift+Tab');
          await p.keyboard.press('Tab');
          await expect(button).toBeFocused();
          const focus = await button.evaluate((e) => ({
            outline: getComputedStyle(e).outlineStyle,
            width: getComputedStyle(e).outlineWidth,
            color: getComputedStyle(e).outlineColor,
            background: getComputedStyle(document.getElementById('comparison')).backgroundColor,
          }));
          expect(focus.outline).not.toBe('none');
          expect(parseFloat(focus.width)).toBeGreaterThanOrEqual(2);
          const ratio = contrastRatio(parseColor(focus.color), parseColor(focus.background));
          report.focus.push({
            viewport: width,
            state: name,
            ...focus,
            ratio,
            criterion: 'SC 1.4.11 authored outline vs comparison panel only',
          });
          expect(ratio).toBeGreaterThanOrEqual(3);
          await scan(name);
          await p
            .locator('#comparison')
            .screenshot({ path: path.join(out, `${width}-${name}.png`) });
          expect(
            await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
          ).toBe(true);
        });
      await check(
        'old response, backend error and owner-unavailable never become comparable',
        async () => {
          for (const name of ['old', 'error', 'owner404']) {
            state = name;
            await key(button);
            await expect(panel).toHaveCount(0);
            await expect(p.locator('#comparison [role=alert]')).toContainText(
              name === 'owner404'
                ? 'unavailable in the current owner'
                : 'could not be established safely',
            );
          }
        },
      );
      await check('duplicate read and delayed RFQ A result cannot replace B context', async () => {
        state = 'delayed';
        const n = requests.filter((r) => r.path.endsWith('/compare')).length;
        await button.focus();
        await button.press('Enter');
        await expect(button).toBeDisabled();
        await p.keyboard.press('Space');
        expect(requests.filter((r) => r.path.endsWith('/compare')).length).toBe(n + 1);
        const select = p.locator('select[name=saved-rfq]');
        await select.focus();
        await select.press('End');
        await select.press('Enter');
        await expect(select).toHaveValue(other);
        await expect(button).toBeEnabled();
        release();
        await expect(panel).toHaveCount(0);
        state = 'incomplete';
        await key(button);
        await expect(panel).toContainText('Requested quantity: 200');
        expect(new URL(p.url()).searchParams.get('rfq_id')).toBe(other);
      });
      await check(
        'reload restores URL-scoped RFQ, not a saved comparison or normalized price',
        async () => {
          await p.reload();
          await expect(p.locator('select[name=saved-rfq]')).toHaveValue(other);
          await expect(panel).toHaveCount(0);
          await key(button);
          await expect(panel).toContainText('Requested quantity: 200');
        },
      );
      await check(
        'query navigation and browser history never retain another RFQ comparison',
        async () => {
          await p.evaluate((route) => {
            history.pushState(null, '', route);
            dispatchEvent(new PopStateEvent('popstate'));
          }, route);
          await expect(p.locator('select[name=saved-rfq]')).toHaveValue(rfq);
          await expect(panel).toHaveCount(0);
          await key(button);
          await expect(panel).toContainText('Requested quantity: 100');
          await p.goBack();
          await expect(p.locator('select[name=saved-rfq]')).toHaveValue(other);
          await expect(panel).toHaveCount(0);
          await p.goForward();
          await expect(p.locator('select[name=saved-rfq]')).toHaveValue(rfq);
          await key(button);
          await expect(panel).toContainText('Requested quantity: 100');
        },
      );
      await check(
        'Economics navigation preserves Product and performs no quote cost import',
        async () => {
          const link = panel.getByRole('link', {
            name: 'Review authoritative Economics inputs',
            exact: true,
          });
          await key(link);
          await expect(p).toHaveURL(new RegExp('/intelligence/sourcing-economics\\?'));
          expect(new URL(p.url()).searchParams.get('opportunity_id')).toBe(ids.op);
          expect(new URL(p.url()).searchParams.get('product')).toBe(base.product.name);
          expect(new URL(p.url()).searchParams.get('supplier_id')).toBe(ids.supplier);
          expect(
            requests.filter((r) => r.method !== 'GET' && !r.path.endsWith('/auth/login')),
          ).toEqual([]);
        },
      );
      expect(base.state.writes).toEqual([]);
      await check('missing RFQ is not substituted or compared', async () => {
        await p.goto(origin + route.replace('&rfq_id=' + rfq, ''));
        await expect(p.locator('select[name=saved-rfq]')).toHaveValue('');
        await expect(button).toBeDisabled();
        await expect(p.locator('#comparison')).toContainText(
          'Select the exact saved local pricing draft',
        );
        await expect(panel).toHaveCount(0);
      });
    } finally {
      release?.();
      await context.tracing.stop({ path: path.join(out, `${width}-trace.zip`) });
      await context.close();
      await new Promise((r) => server.close(r));
      report.viewports.push({
        width,
        server_stopped: !server.listening,
        requests,
        fixture_writes: base.state.writes,
      });
    }
  }
  report.status = 'PASS_OFFLINE_LEGACY_GATE';
} catch {
  report.status = 'FAIL';
  process.exitCode = 1;
} finally {
  await browser.close();
  report.browser_closed = true;
  report.passed = report.checks.filter((c) => c.status === 'PASS').length;
  report.failed = report.checks.filter((c) => c.status === 'FAIL').length;
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      out,
      status: report.status,
      passed: report.passed,
      failed: report.failed,
      axe_scans: report.axe.length,
    }),
  );
}
