// Actual compiled Angular + owned synthetic HTTP fixture. No database or real API proxy.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import { makeGoalFixture, goalIds } from './goal-context-fixture.mjs';
import { contrastRatio, parseColor } from './wp7br1-contrast.mjs';
const expect = baseExpect.configure({ timeout: 15000 });
const root = path.resolve('tmp/qa-mobile-logout-build/browser');
await fs.access(path.join(root, 'index.html'));
const out = path.resolve(`tmp/qa-mobile-logout-evidence/run-${Date.now()}`);
await fs.mkdir(out, { recursive: true });
const report = {
  scope: 'OFFLINE_AUTH_AND_SERVER_SESSION_SIMULATED_NO_DATABASE',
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
  for (const width of [1440, 390, 700, 701]) {
    const fixture = makeGoalFixture(),
      requests = [];
    let outcome = 'success',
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
          if (req.method === 'POST' && url.pathname === '/api/v1/auth/logout') {
            if (outcome === 'delayed')
              await new Promise((resolve) => {
                release = resolve;
              });
            if (outcome === 'failure')
              r = { status: 503, body: { detail: 'Synthetic logout service unavailable' } };
            else {
              fixture.base.state.signedIn = false;
              r = { status: 204 };
            }
          } else r = fixture.handle(req.method, url, body);
          res.writeHead(r.status, {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...r.headers,
          });
          res.end(r.status === 204 ? undefined : JSON.stringify(r.body));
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
    const origin = `http://127.0.0.1:${server.address().port}`,
      target = `/intelligence/business-agent?goal_id=${goalIds.a}`;
    const context = await browser.newContext({
      viewport: { width, height: width <= 700 ? 844 : 1000 },
      isMobile: width <= 700,
      hasTouch: width <= 700,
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
    const menu = p.locator('details.mobile-menu'),
      summary = menu.locator('summary').first();
    const logout = p.getByRole('button', { name: 'Log out', exact: true });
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
    async function login() {
      await p.goto(origin + '/login?returnUrl=' + encodeURIComponent(target));
      await p.locator('#email').fill('offline@example.test');
      await p.locator('#password').fill('OfflineFixtureOnly!');
      await p.getByRole('button', { name: 'Sign in', exact: true }).press('Enter');
      await expect(p).toHaveURL(origin + target);
      await expect(p.locator('.goal-card h3')).toHaveText(fixture.goals[1].raw_goal);
    }
    async function expose() {
      if (width <= 700) {
        await summary.focus();
        await summary.press('Enter');
        await expect(menu).toHaveJSProperty('open', true);
      }
      await expect(logout).toHaveCount(1);
      await expect(logout).toBeVisible();
    }
    async function scan(name, selector) {
      await p.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
      const r = await p.evaluate(async (selector) => {
        const a = await window.axe.run(
          { include: [selector] },
          { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } },
        );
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
      }, selector);
      report.axe.push({ width, name, ...r });
      expect(r.violations).toEqual([]);
    }
    try {
      await check(
        'sign-in reaches exact older goal and responsive logout has one reachable name',
        async () => {
          await login();
          await expose();
        },
      );
      await check('native Tab/Shift+Tab and visible focus, no horizontal overflow', async () => {
        if (width <= 700) {
          await summary.focus();
          await p.keyboard.press('Tab');
        } else await logout.focus();
        await expect(logout).toBeFocused();
        const focus = await logout.evaluate((el) => {
          const s = getComputedStyle(el);
          return {
            outline: s.outlineStyle,
            width: s.outlineWidth,
            color: s.outlineColor,
            background: getComputedStyle(el.closest('details,aside')).backgroundColor,
          };
        });
        const ratio = contrastRatio(parseColor(focus.color), parseColor(focus.background));
        report.focus.push({
          viewport_width: width,
          ...focus,
          ratio,
          criterion: '1.4.11',
          scope:
            'Authored solid outline against adjacent dark container only; not blanket WCAG conformance',
        });
        expect(focus.outline).not.toBe('none');
        expect(parseFloat(focus.width)).toBeGreaterThanOrEqual(2);
        expect(ratio).toBeGreaterThanOrEqual(3);
        await p.keyboard.press('Shift+Tab');
        await expect(logout).not.toBeFocused();
        await p.keyboard.press('Tab');
        await expect(logout).toBeFocused();
        expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
          true,
        );
        await logout.screenshot({ path: path.join(out, `${width}-logout-focus.png`) });
        await p.screenshot({
          path: path.join(out, `${width}-logout-focus-context.png`),
          fullPage: true,
        });
        await scan('logout shell', width <= 700 ? 'details.mobile-menu' : 'aside');
      });
      await check(
        'mobile dismissal returns summary focus; navigation closes menu and focuses main',
        async () => {
          if (width > 700) {
            await expect(menu).not.toBeVisible();
            return;
          }
          await logout.press('Escape');
          await expect(menu).toHaveJSProperty('open', false);
          await expect(summary).toBeFocused();
          await expect(logout).toHaveCount(0);
          await summary.press('Space');
          await expect(menu).toHaveJSProperty('open', true);
          const nav = menu.getByRole('link', { name: 'My Research', exact: true });
          await nav.focus();
          await nav.press('Enter');
          await expect(p).toHaveURL(origin + '/intelligence/research');
          await expect(menu).toHaveJSProperty('open', false);
          await expect(p.locator('#main-content')).toBeFocused();
          const older = p
            .getByRole('article')
            .filter({
              has: p.getByRole('heading', { name: fixture.goals[1].raw_goal, exact: true }),
            })
            .getByRole('link', { name: 'Open goal, plan and research', exact: true });
          await older.press('Enter');
          await expect(p).toHaveURL(origin + target);
          await expose();
        },
      );
      await check(
        'Enter logout awaits simulated 204 and reaches focused sign-in with no authenticated shell',
        async () => {
          const response = p.waitForResponse(
            (r) => r.url() === origin + '/api/v1/auth/logout' && r.request().method() === 'POST',
          );
          await logout.press('Enter');
          expect((await response).status()).toBe(204);
          await expect(p).toHaveURL(origin + '/login');
          await expect(p.locator('#email')).toBeFocused();
          await expect(p.locator('.app-shell')).toHaveCount(0);
          expect(fixture.base.state.signedIn).toBe(false);
          expect((await context.request.get(origin + '/api/v1/auth/me')).status()).toBe(401);
          await scan('sign-in after logout', '.auth-panel');
          await p.screenshot({ path: path.join(out, `${width}-sign-in.png`) });
        },
      );
      await check(
        'protected reload requires authentication, fresh sign-in restores exact URL and goal',
        async () => {
          await p.goto(origin + target);
          await expect(p).toHaveURL(origin + '/login?returnUrl=' + encodeURIComponent(target));
          await login();
          await p.reload();
          await expect(p).toHaveURL(origin + target);
          await expect(p.locator('.goal-card h3')).toHaveText(fixture.goals[1].raw_goal);
        },
      );
      await check(
        'Space logout failure clears client state, redirects with safe unconfirmed-server message',
        async () => {
          outcome = 'failure';
          await expose();
          const count = requests.filter((r) => r.path.endsWith('/auth/logout')).length;
          await logout.focus();
          await logout.press('Space');
          await expect(p).toHaveURL(origin + '/login');
          await expect(p.getByRole('alert')).toContainText('server logout could not be confirmed');
          await expect(p.getByRole('alert')).not.toContainText(
            'Synthetic logout service unavailable',
          );
          await expect(p.locator('#email')).toBeFocused();
          await expect(p.locator('.app-shell')).toHaveCount(0);
          expect(requests.filter((r) => r.path.endsWith('/auth/logout')).length).toBe(count + 1);
          expect(fixture.base.state.signedIn).toBe(true); // Failed request is NOT server revocation.
          await scan('failed logout message', '.auth-panel');
          await p.screenshot({ path: path.join(out, `${width}-failed-logout.png`) });
          // Client-side protected navigation uses the real guard without reinitializing the app.
          await p.evaluate((target) => {
            history.pushState(null, '', target);
            dispatchEvent(new PopStateEvent('popstate'));
          }, target);
          await expect(p).toHaveURL(origin + '/login?returnUrl=' + encodeURIComponent(target));
        },
      );
      await check(
        'failed server logout may restore server session on reload; retry is single-use in flight',
        async () => {
          await p.goto(origin + target);
          await expect(p.locator('.app-shell')).toBeVisible();
          await expect(p.locator('.goal-card h3')).toHaveText(fixture.goals[1].raw_goal);
          await expose();
          outcome = 'delayed';
          const count = requests.filter((r) => r.path.endsWith('/auth/logout')).length;
          await logout.press('Enter');
          await expect(logout).toBeDisabled();
          await p.keyboard.press('Space');
          expect(requests.filter((r) => r.path.endsWith('/auth/logout')).length).toBe(count + 1);
          await expect(p).toHaveURL(origin + target);
          expect(fixture.base.state.signedIn).toBe(true);
          release();
          await expect(p).toHaveURL(origin + '/login');
          await expect(p.locator('#email')).toBeFocused();
          await expect(p.getByRole('alert')).toHaveCount(0);
          expect(fixture.base.state.signedIn).toBe(false);
        },
      );
      expect(fixture.state.writes).toEqual([]);
      expect(fixture.base.state.writes).toEqual([]);
    } finally {
      release?.();
      await context.tracing.stop({ path: path.join(out, `${width}-trace.zip`) });
      await context.close();
      await new Promise((r) => server.close(r));
      report.viewports.push({
        width,
        server_stopped: !server.listening,
        requests,
        fixture_goal_mutations: fixture.state.writes,
      });
    }
  }
  expect(report.external).toEqual([]);
  expect(report.page_errors).toEqual([]);
  report.status = 'PASS_OFFLINE_UI_LOGOUT';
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
