// Owned offline HTTP contract + actual Angular; never a database or real provider proxy.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import { makeGoalFixture, goalIds } from './goal-context-fixture.mjs';
import { trustCases, unknownReadiness } from './research-trust-cases.mjs';
const mode = process.argv[2];
if (!['before', 'after'].includes(mode)) throw Error('EXPLICIT_TRUST_COPY_MODE_REQUIRED');
const expect = baseExpect.configure({ timeout: 15000 });
const root = path.resolve(
  mode === 'before' ? 'tmp/qa-persisted-goal-guidance-build/browser' : 'tmp/qa-trust-copy/browser',
);
await fs.access(path.join(root, 'index.html'));
// Evidence must not live below Angular's output root (ng build deletes it).
const out = path.resolve(`tmp/qa-trust-copy-evidence/evidence-${mode}-${Date.now()}`);
await fs.mkdir(out, { recursive: true });
const report = {
  mode,
  scope: 'OFFLINE_CONTRACT_ONLY_AUTH_AND_PERSISTENCE_SIMULATED',
  checks: [],
  axe: [],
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
    const fixture = makeGoalFixture();
    let current = trustCases[0];
    const requests = [];
    const server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        if (url.pathname.startsWith('/api/')) {
          const chunks = [];
          for await (const d of req) chunks.push(d);
          const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
          requests.push({ path: url.pathname, method: req.method });
          let r = fixture.handle(req.method, url, body);
          if (
            fixture.base.state.signedIn &&
            req.method === 'GET' &&
            url.pathname === '/api/v1/intelligence/external/policy'
          )
            r = {
              status: current.policyError ? 503 : 200,
              body: current.policyError
                ? { detail: 'Synthetic policy read unavailable' }
                : current.policy,
            };
          if (
            req.method === 'GET' &&
            url.pathname === `/api/v1/commerce-journeys/${goalIds.a}` &&
            r.status === 200
          ) {
            if (current.journeyError)
              r = { status: 404, body: { detail: 'Synthetic journey unavailable' } };
            else {
              r.body.journey.trust = current.trust;
              r.body.journey.commercial_readiness = structuredClone(unknownReadiness);
            }
          }
          res
            .writeHead(r.status, {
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
    const p = await context.newPage();
    p.on('pageerror', (e) => report.page_errors.push(e.name));
    async function key(link) {
      await link.focus();
      await expect(link).toBeFocused();
      await p.keyboard.press('Shift+Tab');
      await expect(link).not.toBeFocused();
      await p.keyboard.press('Tab');
      await expect(link).toBeFocused();
      await p.keyboard.press('Enter');
    }
    async function check(name, fn) {
      try {
        await fn();
        report.checks.push({ width, name, status: 'PASS' });
      } catch (e) {
        report.checks.push({ width, name, status: 'FAIL', error: e.message.slice(0, 700) });
        await p.screenshot({ path: path.join(out, `${width}-failure.png`), fullPage: true });
        throw e;
      }
    }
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
      const scoped = origin + `/intelligence/business-agent?goal_id=${goalIds.a}`,
        panel = p.locator('app-commerce-journey-context'),
        policy = p.locator('.agent-page > p.agent-notice strong');
      if (mode === 'before') {
        await check(
          'reproduce UNKNOWN projection incorrectly described as unrecorded despite DISABLED policy',
          async () => {
            await expect(panel.locator('.journey-trust')).toContainText(
              'Provider mode is not recorded for this goal yet',
            );
            await expect(policy).toContainText('Research mode: DISABLED');
            await panel.screenshot({ path: path.join(out, `${width}-before.png`) });
          },
        );
      } else {
        await p.addScriptTag({
          path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
        });
        for (const state of trustCases) {
          current = state;
          await check(state.id, async () => {
            const start = requests.length;
            await p.goto(scoped);
            await expect(policy).toContainText(state.policyText);
            await expect(policy).toHaveAttribute('role', 'status');
            await expect(p.locator('.agent-page > p.agent-notice')).toContainText(
              'Local readiness, HUMAN review and marketplace publishing authorization are separate',
            );
            if (state.journeyError) {
              await expect(panel.locator('app-error-state')).toBeVisible();
              await expect(panel.locator('.journey-trust')).toHaveCount(0);
              await expect(
                panel.getByRole('button', { name: 'Confirm goal context', exact: true }),
              ).toHaveCount(0);
            } else {
              await expect(panel.locator('.journey-trust')).toContainText(state.recordText);
              await expect(panel).not.toContainText(
                'Provider mode is not recorded for this goal yet',
              );
              await expect(panel).not.toContainText('publish now');
              await expect(panel).toContainText('Commercial evidence readiness: UNKNOWN');
              await expect(panel).toContainText('Confirm goal context');
              const link = panel.locator('app-commerce-next-action a');
              expect(
                new URL(await link.getAttribute('href'), origin).searchParams.get('goal_id'),
              ).toBe(goalIds.a);
              await key(link);
              await expect(p).toHaveURL(scoped);
            }
            expect(
              requests
                .slice(start)
                .filter((r) => r.path.startsWith('/api/v1/commerce-journeys/'))
                .every((r) => r.path === `/api/v1/commerce-journeys/${goalIds.a}`),
            ).toBe(true);
            await p.addScriptTag({
              path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
            });
            const axe = await p.evaluate(async () => {
              const r = await window.axe.run(
                { include: [['app-commerce-journey-context'], ['.agent-page > p.agent-notice']] },
                { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } },
              );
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
            report.axe.push({ width, state: state.id, ...axe });
            expect(axe.violations).toEqual([]);
            expect(
              await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            ).toBe(true);
            await panel.screenshot({ path: path.join(out, `${width}-${state.id}-context.png`) });
            await policy
              .locator('..')
              .screenshot({ path: path.join(out, `${width}-${state.id}-policy.png`) });
          });
        }
        await check(
          'reload retains exact goal and current disabled configuration without mutation',
          async () => {
            current = trustCases[0];
            await p.goto(scoped);
            await expect(policy).toContainText('execution is disabled');
            await p.reload();
            await expect(policy).toContainText('execution is disabled');
            await expect(panel.locator('.journey-trust')).toContainText(
              'projection does not identify',
            );
            await expect(p.locator('.goal-card h3')).toHaveText(fixture.goals[1].raw_goal);
            expect(fixture.state.writes).toEqual([]);
            expect(fixture.base.state.writes).toEqual([]);
          },
        );
      }
    } finally {
      await context.close();
      await new Promise((r) => server.close(r));
      report.viewports.push({
        width,
        server_stopped: !server.listening,
        requests,
        goal_mutations: fixture.state.writes,
      });
    }
  }
  report.status = mode === 'before' ? 'DEFECT_REPRODUCED' : 'PASS_OFFLINE_COPY_CONTRACT';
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
      scans: report.axe.length,
    }),
  );
}
