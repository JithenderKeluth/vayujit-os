// Production Angular / synthetic HTTP contract only. No database or API proxy.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import { makeGoalFixture, goalIds } from './goal-context-fixture.mjs';
const expect = baseExpect.configure({ timeout: 15000 }),
  mode = process.argv[2];
if (!['before', 'after'].includes(mode)) throw Error('EXPLICIT_GOAL_FIXTURE_MODE_REQUIRED');
const root = path.resolve(`tmp/qa-goal-context/${mode}/browser`),
  out = path.resolve(`tmp/qa-goal-context/evidence-${mode}-${Date.now()}`);
await fs.access(path.join(root, 'index.html'));
await fs.mkdir(out, { recursive: true });
const report = {
  mode,
  scope: 'OFFLINE_ANGULAR_CONTRACT_NOT_REAL_AUTH_OR_POSTGRESQL',
  checks: [],
  axe: [],
  external: [],
  errors: [],
  viewports: [],
  build_index_sha256: crypto
    .createHash('sha256')
    .update(await fs.readFile(path.join(root, 'index.html')))
    .digest('hex'),
};
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
});
report.browser = browser.version();
try {
  for (const width of [1440, 390]) {
    const fixture = makeGoalFixture(),
      server = http.createServer(async (req, res) => {
        try {
          const url = new URL(req.url, 'http://127.0.0.1');
          if (url.pathname.startsWith('/api/')) {
            const chunks = [];
            for await (const c of req) chunks.push(c);
            const r = fixture.handle(
              req.method,
              url,
              chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {},
            );
            if (r.delay) await new Promise((resolve) => setTimeout(resolve, r.delay));
            res.writeHead(r.status, {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
              ...r.headers,
            });
            res.end(JSON.stringify(r.body));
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
          const real = await fs
              .stat(file)
              .then((s) => (s.isFile() ? file : null))
              .catch(() => null),
            target = real || path.join(root, 'index.html');
          res.writeHead(200, {
            'Content-Type':
              {
                '.html': 'text/html',
                '.js': 'text/javascript',
                '.css': 'text/css',
                '.svg': 'image/svg+xml',
                '.png': 'image/png',
                '.woff2': 'font/woff2',
              }[path.extname(target)] || 'application/octet-stream',
            'Cache-Control': 'no-store',
          });
          res.end(await fs.readFile(target));
        } catch {
          res.writeHead(500).end();
        }
      });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const c = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 1000 },
      isMobile: width < 500,
      hasTouch: width < 500,
      serviceWorkers: 'block',
    });
    await c.route('**/*', (r) =>
      new URL(r.request().url()).origin === origin
        ? r.continue()
        : (report.external.push('NON_FIXTURE_ORIGIN'), r.abort()),
    );
    const p = await c.newPage();
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => report.errors.push(e.name));
    async function check(name, fn) {
      try {
        await fn();
        report.checks.push({ width, name, status: 'PASS' });
      } catch (e) {
        report.checks.push({ width, name, status: 'FAIL', error: e.message.slice(0, 600) });
        await p
          .screenshot({ path: path.join(out, `${width}-failure.png`), fullPage: true })
          .catch(() => {});
        throw e;
      }
    }
    async function key(locator) {
      await expect(locator).toBeEnabled();
      await locator.focus();
      await expect(locator).toBeFocused();
      await p.keyboard.press('Shift+Tab');
      await expect(locator).not.toBeFocused();
      await p.keyboard.press('Tab');
      await expect(locator).toBeFocused();
      await p.keyboard.press('Enter');
    }
    const panel = p.locator('app-commerce-journey-context');
    const url = (id) => origin + `/intelligence/business-agent?goal_id=${id}`;
    try {
      await p.goto(origin + '/login?returnUrl=' + encodeURIComponent('/intelligence/research'));
      await p.locator('#email').fill('offline@example.test');
      await p.locator('#password').fill('OfflineFixtureOnly!');
      await key(p.getByRole('button', { name: 'Sign in', exact: true }));
      await expect(p).toHaveURL(origin + '/intelligence/research');
      await key(
        p
          .getByRole('article')
          .filter({ has: p.getByRole('heading', { name: fixture.goals[1].raw_goal, exact: true }) })
          .getByRole('link', { name: 'Open goal, plan and research', exact: true }),
      );
      await expect(p).toHaveURL(url(goalIds.a));
      await expect(p.locator('.goal-card h3')).toHaveText(fixture.goals[1].raw_goal);
      if (mode === 'before') {
        await check(
          'reproduction: explicit Goal A card is paired with active Goal B guidance',
          async () => {
            await expect(panel.getByRole('group', { name: 'Active goal context' })).toContainText(
              'FLIPKART_IN',
            );
            expect(fixture.state.requests.some((r) => r.path === '/commerce-journeys/active')).toBe(
              true,
            );
          },
        );
        await check(
          'reproduction: summary and next-action Business Agent links omit goal identity',
          async () => {
            for (const link of await panel.locator('a[href="/intelligence/business-agent"]').all())
              expect(
                new URL(await link.getAttribute('href'), origin).searchParams.has('goal_id'),
              ).toBe(false);
            await panel.screenshot({ path: path.join(out, `${width}-wrong-guidance-before.png`) });
          },
        );
      } else {
        await check(
          'saved-research entry, summary/actions and reload retain Goal A not active B',
          async () => {
            await expect(panel).toContainText('AMAZON_IN');
            expect(fixture.state.requests.some((r) => r.path === '/commerce-journeys/active')).toBe(
              false,
            );
            const links = panel.locator('a[href*="/intelligence/business-agent?"]');
            await expect(links).toHaveCount(4);
            for (const link of await links.all())
              expect(
                new URL(await link.getAttribute('href'), origin).searchParams.get('goal_id'),
              ).toBe(goalIds.a);
            await key(panel.locator('app-commerce-next-action a'));
            await expect(p).toHaveURL(url(goalIds.a));
            await p.reload();
            await expect(panel).toContainText('AMAZON_IN');
            await panel.screenshot({ path: path.join(out, `${width}-scoped-guidance.png`) });
          },
        );
        await check(
          'context confirmation targets only the displayed goal and fixture save survives reload',
          async () => {
            await key(panel.getByRole('button', { name: 'Confirm goal context', exact: true }));
            await expect(panel).toContainText('Goal context confirmed.');
            expect(fixture.state.writes).toEqual([
              { operation: 'fixture_context_confirmation', goal_id: goalIds.a },
            ]);
            await p.reload();
            await expect(panel).toContainText('AMAZON_IN');
            await expect(
              panel.getByRole('button', { name: 'Confirm goal context', exact: true }),
            ).toHaveCount(0);
            expect(fixture.state.confirmed.has(goalIds.b)).toBe(false);
          },
        );
        await check(
          'historical saved-goal RouterLink changes scope without replacing identities',
          async () => {
            await key(p.getByText('Previous research (1)', { exact: true }));
            await key(p.getByRole('link', { name: 'Open saved goal and research', exact: true }));
            await expect(p).toHaveURL(url(goalIds.b));
            await expect(panel).toContainText('FLIPKART_IN');
            await p.reload();
            await expect(p.locator('.goal-card h3')).toHaveText(fixture.goals[0].raw_goal);
            await expect(panel).toContainText('FLIPKART_IN');
          },
        );
        await check(
          'explicit unavailable goal has a useful error and never substitutes active B',
          async () => {
            fixture.state.denied.add(goalIds.a);
            await p.goto(url(goalIds.a));
            await expect(panel.locator('app-error-state')).toBeVisible();
            await expect(panel).toContainText('No different goal');
            await expect(panel.locator('app-commerce-next-action')).toHaveCount(0);
            await expect(
              panel.getByRole('button', { name: 'Confirm goal context', exact: true }),
            ).toHaveCount(0);
            await panel.screenshot({ path: path.join(out, `${width}-unavailable.png`) });
            fixture.state.denied.delete(goalIds.a);
            await key(panel.getByRole('button', { name: 'Retry journey guidance', exact: true }));
            await expect(panel).toContainText('AMAZON_IN');
          },
        );
        await check(
          'invalid explicit identifier fails closed without a scoped or active lookup',
          async () => {
            const before = fixture.state.requests.length;
            await p.goto(url('not-a-uuid'));
            await expect(panel.locator('app-error-state')).toBeVisible();
            expect(
              fixture.state.requests
                .slice(before)
                .filter((r) => r.path.startsWith('/commerce-journeys/')),
            ).toEqual([]);
            await expect(panel.locator('app-commerce-next-action')).toHaveCount(0);
          },
        );
        await check('late Goal A response cannot overwrite newly selected Goal B', async () => {
          fixture.state.delay[goalIds.a] = 700;
          const response = p.waitForResponse(
            (r) => new URL(r.url()).pathname === `/api/v1/commerce-journeys/${goalIds.a}`,
          );
          response.catch(() => {});
          await p.goto(url(goalIds.a));
          await key(p.getByText('Previous research (1)', { exact: true }));
          await key(p.getByRole('link', { name: 'Open saved goal and research', exact: true }));
          await expect(p).toHaveURL(url(goalIds.b));
          await expect(panel).toContainText('FLIPKART_IN');
          await response;
          await expect(panel).toContainText('FLIPKART_IN');
          await expect(panel).not.toContainText('AMAZON_IN');
          fixture.state.delay[goalIds.a] = 0;
        });
        await check(
          'active read failure is not an empty installation; genuine empty stays available',
          async () => {
            fixture.state.activeFailure = true;
            await p.goto(origin + '/intelligence/business-agent');
            await expect(panel.locator('app-error-state')).toBeVisible();
            await expect(panel).not.toContainText('Start a guided journey');
            fixture.state.activeFailure = false;
            fixture.state.activeEmpty = true;
            await key(panel.getByRole('button', { name: 'Retry journey guidance', exact: true }));
            await expect(panel).toContainText('Start a guided journey');
            fixture.state.activeEmpty = false;
          },
        );
        await check(
          'affected guidance axe, viewport and safety retain original approval/provider boundaries',
          async () => {
            await p.goto(url(goalIds.a));
            await expect(panel).toContainText('AMAZON_IN');
            await p.addScriptTag({
              path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
            });
            const r = await panel.evaluate(async (el) => {
              const r = await window.axe.run(el, {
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
            report.axe.push({ width, ...r });
            expect(r.violations).toEqual([]);
            expect(
              await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
            ).toBe(true);
            expect(fixture.state.writes).toHaveLength(1);
            expect(fixture.base.state.writes).toHaveLength(0);
            await panel.screenshot({ path: path.join(out, `${width}-final.png`) });
          },
        );
      }
    } finally {
      await c.close();
      await new Promise((r) => server.close(r));
      report.viewports.push({
        width,
        owned_server_stopped: !server.listening,
        requests: fixture.state.requests,
        writes: fixture.state.writes,
      });
    }
  }
  report.status =
    mode === 'before' ? 'DEFECT_REPRODUCED' : 'PASS_OFFLINE_CONTRACT_PERSISTENCE_SIMULATED';
} catch {
  report.status = 'FAIL';
  process.exitCode = 1;
} finally {
  await browser.close();
  report.browser_closed = true;
  report.passed = report.checks.filter((x) => x.status === 'PASS').length;
  report.failed = report.checks.filter((x) => x.status === 'FAIL').length;
  await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      output: out,
      status: report.status,
      passed: report.passed,
      failed: report.failed,
    }),
  );
}
