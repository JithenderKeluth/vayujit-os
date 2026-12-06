// Actual compiled Angular, owned loopback synthetic API only. Never a database/provider proxy.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import { makeGoalFixture, goalIds } from './goal-context-fixture.mjs';
import { resolveContrast, waitForTransitions } from './wp7br1-contrast.mjs';
const expect = baseExpect.configure({ timeout: 15000 });
const mode = process.argv[2];
if (!['before', 'after'].includes(mode)) throw Error('EXPLICIT_AUTH_BOUNDARY_MODE_REQUIRED');
const root = path.resolve(
  mode === 'before' ? 'tmp/qa-mobile-logout-build/browser' : 'tmp/qa-auth-boundary-build/browser',
);
await fs.access(path.join(root, 'index.html'));
const out = path.resolve(`tmp/qa-auth-boundary-evidence/${mode}-${Date.now()}`);
await fs.mkdir(out, { recursive: true });
const report = {
  mode,
  scope: 'OFFLINE_SYNTHETIC_AUTH_AND_PERSISTENCE_NO_DATABASE',
  checks: [],
  measurements: [],
  axe: [],
  external: [],
  page_errors: [],
  contexts: [],
};
for (const channel of ['chrome', 'msedge']) {
  let browser;
  try {
    browser = await chromium.launch({
      channel,
      headless: true,
      args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
    });
  } catch {
    report.checks.push({
      channel,
      status: 'BLOCKED',
      name: 'installed browser launch unavailable',
    });
    continue;
  }
  try {
    for (const width of [1440, 390]) {
      const fixture = makeGoalFixture(),
        requests = [];
      let loginOutcome = 'success',
        release,
        ownerExists = true;
      const server = http.createServer(async (req, res) => {
        try {
          const url = new URL(req.url, 'http://127.0.0.1');
          if (url.pathname.startsWith('/api/')) {
            const chunks = [];
            for await (const d of req) chunks.push(d);
            const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
            requests.push({ path: url.pathname, method: req.method });
            if (url.pathname === '/api/v1/auth/login' && loginOutcome === 'delayed')
              await new Promise((r) => {
                release = r;
              });
            const r =
              url.pathname === '/api/v1/auth/setup-status'
                ? { status: 200, body: { ownerExists } }
                : url.pathname === '/api/v1/auth/login' && loginOutcome === 'failure'
                  ? { status: 401, body: { detail: 'Invalid email or password.' } }
                  : fixture.handle(req.method, url, body);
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
      const origin = `http://127.0.0.1:${server.address().port}`,
        target = `/intelligence/business-agent?goal_id=${goalIds.a}`;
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
      async function check(name, fn) {
        try {
          await fn();
          report.checks.push({ channel, width, name, status: 'PASS' });
        } catch (e) {
          report.checks.push({
            channel,
            width,
            name,
            status: 'FAIL',
            error: e.message.slice(0, 700),
          });
          await p.screenshot({
            path: path.join(out, `${channel}-${width}-failure.png`),
            fullPage: true,
          });
          throw e;
        }
      }
      async function measure(selector, state) {
        const el = p.locator(selector);
        await el.scrollIntoViewIfNeeded();
        expect(await waitForTransitions(el)).toBe(true);
        const m = await el.evaluate((el) => {
          const s = getComputedStyle(el),
            r = el.getBoundingClientRect(),
            hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
            ancestors = [];
          for (let a = el; a; a = a.parentElement) {
            const c = getComputedStyle(a);
            ancestors.push({
              backgroundColor: c.backgroundColor,
              backgroundImage: c.backgroundImage,
              opacity: c.opacity,
            });
          }
          return {
            color: s.color,
            borderColor: s.borderTopColor,
            borderWidth: s.borderTopWidth,
            borderStyle: s.borderTopStyle,
            outlineColor: s.outlineColor,
            outlineWidth: s.outlineWidth,
            outlineStyle: s.outlineStyle,
            textShadow: s.textShadow,
            fontSize: parseFloat(s.fontSize),
            fontWeight: parseInt(s.fontWeight),
            disabled: el.matches(':disabled'),
            visible: r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight,
            obscured: !!hit && !el.contains(hit),
            focused: document.activeElement === el,
            ancestors,
          };
        });
        const common = { ...m, fontSize: 24, fontWeight: 700, textShadow: 'none' };
        const inner = resolveContrast({ ...common, color: m.borderColor }),
          outer = resolveContrast({
            ...common,
            color: m.borderColor,
            ancestors: m.ancestors.slice(1),
          });
        const focus = m.focused
          ? resolveContrast({ ...common, color: m.outlineColor, ancestors: m.ancestors.slice(1) })
          : null;
        report.measurements.push({
          channel,
          browser: browser.version(),
          width,
          selector,
          state,
          rendered: m,
          border_inside: { ...inner, criterion: '1.4.11' },
          border_outside: { ...outer, criterion: '1.4.11' },
          focus: focus
            ? {
                ...focus,
                criterion: '1.4.11',
                scope: 'authored outline vs adjacent solid background only',
              }
            : null,
        });
        expect(m.borderStyle).toBe('solid');
        expect(parseFloat(m.borderWidth)).toBeGreaterThanOrEqual(1);
        if (mode === 'before') {
          expect(inner.ratio).toBeLessThan(3);
          expect(outer.ratio).toBeLessThan(3);
        } else {
          expect(inner.status).toBe('PASS');
          expect(outer.status).toBe('PASS');
        }
        if (focus) {
          expect(m.outlineStyle).toBe('solid');
          expect(parseFloat(m.outlineWidth)).toBeGreaterThanOrEqual(3);
          expect(focus.status).toBe('PASS');
        }
      }
      async function scan(state) {
        await p.addScriptTag({
          path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
        });
        const a = await p.evaluate(async () => {
          const r = await window.axe.run('.auth-panel', {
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
        report.axe.push({ channel, width, state, ...a });
        expect(a.violations).toEqual([]);
      }
      try {
        await p.goto(origin + '/login?returnUrl=' + encodeURIComponent(target));
        const email = p.locator('#email'),
          password = p.locator('#password'),
          submit = p.getByRole('button', { name: 'Sign in', exact: true }),
          toggle = p.getByRole('button', { name: 'Show password', exact: true });
        if (mode === 'before') {
          await check(
            'reproduce enabled empty auth boundary below 3:1 through normal login entry',
            async () => {
              await measure('#email', 'empty-normal');
              await measure('#password', 'empty-normal');
              await p.screenshot({
                path: path.join(out, `${channel}-${width}-before.png`),
                fullPage: true,
              });
            },
          );
        } else {
          await check('empty enabled fields and missing-input guard', async () => {
            await measure('#email', 'empty-normal');
            await measure('#password', 'empty-normal');
            await expect(submit).toBeDisabled();
            await password.press('Enter');
            expect(requests.filter((r) => r.path.endsWith('/auth/login')).length).toBe(0);
            await scan('empty');
          });
          await check(
            'Tab/Shift+Tab, hover, focus and native password toggle preserve boundaries',
            async () => {
              await email.focus();
              await email.press('Tab');
              await expect(password).toBeFocused();
              await password.press('Shift+Tab');
              await expect(email).toBeFocused();
              await measure('#email', 'empty-keyboard-focus');
              await email.hover();
              await measure('#email', 'empty-hover-focused');
              await password.focus();
              await password.press('End');
              await measure('#password', 'empty-keyboard-focus');
              await password.fill('OfflineFixtureOnly!');
              await toggle.focus();
              await toggle.press('Space');
              await expect(password).toHaveAttribute('type', 'text');
              await password.focus();
              await measure('#password', 'shown-password');
              await p.getByRole('button', { name: 'Hide password', exact: true }).press('Enter');
              await expect(password).toHaveAttribute('type', 'password');
              await email.fill('not-an-email');
              await expect(submit).toBeDisabled();
              await password.press('Enter');
              expect(requests.filter((r) => r.path.endsWith('/auth/login')).length).toBe(0);
              expect(
                await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
              ).toBe(true);
              await p.screenshot({
                path: path.join(out, `${channel}-${width}-focus.png`),
                fullPage: true,
              });
            },
          );
          await check(
            'rejected login remains rejected; error/typed field contrast and recovery',
            async () => {
              loginOutcome = 'failure';
              await email.fill('offline@example.test');
              await password.fill('OfflineFixtureOnly!');
              const response = p.waitForResponse((r) => r.url().endsWith('/auth/login'));
              await submit.press('Enter');
              expect((await response).status()).toBe(401);
              await expect(p.getByRole('alert')).toHaveText('Invalid email or password.');
              await expect(p.locator('.app-shell')).toHaveCount(0);
              await email.focus();
              await measure('#email', 'rejected-login-focused');
              await password.focus();
              await measure('#password', 'rejected-login-focused');
              await scan('rejected-login');
              await p.screenshot({
                path: path.join(out, `${channel}-${width}-rejected.png`),
                fullPage: true,
              });
            },
          );
          await check(
            'delayed duplicate submit sends one request and preserves exact selected-goal return',
            async () => {
              loginOutcome = 'delayed';
              const prior = requests.filter((r) => r.path.endsWith('/auth/login')).length;
              await submit.focus();
              await submit.press('Enter');
              await expect(
                p.getByRole('button', { name: 'Please wait…', exact: true }),
              ).toBeDisabled();
              await password.press('Enter');
              expect(requests.filter((r) => r.path.endsWith('/auth/login')).length).toBe(prior + 1);
              expect(fixture.base.state.signedIn).toBe(false);
              release();
              await expect(p).toHaveURL(origin + target);
              await expect(p.locator('.goal-card h3')).toHaveText(fixture.goals[1].raw_goal);
              expect(fixture.state.writes).toEqual([]);
              expect(fixture.base.state.writes).toEqual([]);
            },
          );
          await check(
            'shared owner-setup fields retain boundaries and missing-input protection without owner creation',
            async () => {
              ownerExists = false;
              fixture.base.state.signedIn = false; // Explicit in-memory next fixture state, not a real session/database operation.
              await p.goto(origin + '/setup');
              await expect(
                p.getByRole('heading', { name: 'Create your owner account', exact: true }),
              ).toBeVisible();
              for (const selector of ['#full-name', '#email', '#password', '#confirmation']) {
                await p.locator(selector).blur();
                await measure(selector, 'setup-empty-normal');
                await p.locator(selector).focus();
                await p.locator(selector).press('End');
                await measure(selector, 'setup-keyboard-focus');
              }
              await expect(
                p.getByRole('button', { name: 'Create owner', exact: true }),
              ).toBeDisabled();
              await p.locator('#confirmation').press('Enter');
              expect(requests.filter((r) => r.path.endsWith('/auth/setup-owner')).length).toBe(0);
              await scan('shared setup empty');
              await p.screenshot({
                path: path.join(out, `${channel}-${width}-setup.png`),
                fullPage: true,
              });
            },
          );
        }
      } finally {
        release?.();
        await context.tracing.stop({ path: path.join(out, `${channel}-${width}-trace.zip`) });
        await context.close();
        await new Promise((r) => server.close(r));
        report.contexts.push({
          channel,
          browser: browser.version(),
          width,
          server_stopped: !server.listening,
          requests,
        });
      }
    }
  } catch {
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
}
report.passed = report.checks.filter((c) => c.status === 'PASS').length;
report.failed = report.checks.filter((c) => c.status === 'FAIL').length;
report.blocked = report.checks.filter((c) => c.status === 'BLOCKED').length;
report.status =
  report.failed || report.blocked
    ? 'INCOMPLETE'
    : mode === 'before'
      ? 'DEFECT_REPRODUCED'
      : 'PASS_OFFLINE_AUTH_BOUNDARY';
report.owned_browsers_closed = true;
if (report.failed || report.blocked || report.external.length || report.page_errors.length)
  process.exitCode = 1;
await fs.writeFile(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(
  JSON.stringify({
    out,
    status: report.status,
    passed: report.passed,
    failed: report.failed,
    blocked: report.blocked,
    measurements: report.measurements.length,
    scans: report.axe.length,
  }),
);
