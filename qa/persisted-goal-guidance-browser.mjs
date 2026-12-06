// PREPARED adapter. Run only after a new owner-authorized one-database lifecycle.
// No mocked responses, auth overrides or storageState. All data comes from the real app.
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import {
  validGoalSession,
  syntheticGoalSpecs,
  validGoalLogoutContinuation,
} from './persisted-goal-guidance-profile.mjs';
const expect = baseExpect.configure({ timeout: 20000 });
const folder = path.resolve(process.argv[2] || '');
if (path.dirname(folder) !== path.resolve('tmp/qa-persisted-goal-guidance'))
  throw Error('GOAL_SESSION_PATH_DENIED');
const session = JSON.parse(await fs.readFile(path.join(folder, 'session.json'), 'utf8'));
if (!validGoalSession(session) || path.basename(folder) !== session.token)
  throw Error('ATTESTED_GOAL_SESSION_REQUIRED');
const origin = session.origin;
const witness = await fetch(origin + '/__qa/witness').then((r) => r.json());
if (witness.token !== session.token || !witness.disposable) throw Error('GOAL_WITNESS_REQUIRED');
const continuation = process.argv[3] === '--continue-logout-timing';
let ids = { token: session.token, goals: [] };
if (continuation) {
  ids = JSON.parse(await fs.readFile(path.join(folder, 'fixture-ids.json'), 'utf8'));
  const previous = JSON.parse(
    await fs.readFile(path.join(folder, 'goal-browser-report.json'), 'utf8'),
  );
  const baseline = JSON.parse(await fs.readFile(path.join(folder, 'baseline-proof.json'), 'utf8'));
  if (!validGoalLogoutContinuation(session, ids, previous, baseline))
    throw Error('EXACT_LOGOUT_CONTINUATION_STATE_REQUIRED');
  await fs.copyFile(
    path.join(folder, 'goal-browser-report.json'),
    path.join(folder, 'goal-browser-report.attempt-1.json'),
    constants.COPYFILE_EXCL,
  );
} else {
  // Never silently seed a second owner/goal graph.
  try {
    await fs.access(path.join(folder, 'fixture-ids.json'));
    throw Error('GOAL_BROWSER_REPLAY_ALREADY_STARTED');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}
const report = {
  status: 'RUNNING',
  scope: 'REAL_AUTH_PENDING_DATABASE_READBACK',
  token: session.token,
  checks: [],
  requests: [],
  network: [],
  page_errors: [],
  external_requests: [],
  axe: [],
  limits: [],
  reconstruction: [],
};
report.continuation = continuation
  ? {
      reason: 'QA_LOGOUT_RESPONSE_TIMING',
      previous_report: 'goal-browser-report.attempt-1.json',
      new_owner_or_goals_created: false,
    }
  : null;
const credentials = {
  email: `qa-goals-${session.token}@example.com`,
  password: 'SyntheticGoalsOnly!' + session.token,
};
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
});
report.browser = browser.version();
const save = () =>
  fs.writeFile(path.join(folder, 'fixture-ids.json'), JSON.stringify(ids, null, 2));
let current;
async function check(name, fn) {
  report.stage = name;
  try {
    await fn();
    report.checks.push({ name, status: 'PASS' });
  } catch (e) {
    report.checks.push({ name, status: 'FAIL', exception_type: e.constructor.name });
    throw e;
  } finally {
    await fs.writeFile(
      path.join(folder, 'goal-browser-report.json'),
      JSON.stringify(report, null, 2),
    );
  }
}
async function context(width) {
  const c = await browser.newContext({
    viewport: { width, height: width === 390 ? 844 : 1000 },
    isMobile: width === 390,
    hasTouch: width === 390,
    serviceWorkers: 'block',
  });
  await c.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : (report.external_requests.push({ method: route.request().method(), status: 'BLOCKED' }),
        route.abort()),
  );
  const p = await c.newPage();
  current = p;
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => report.page_errors.push({ type: e.name }));
  p.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/'))
      report.requests.push({ path: u.pathname, method: r.method() });
  });
  p.on('response', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/'))
      report.network.push({ path: u.pathname, method: r.request().method(), status: r.status() });
  });
  return { c, p };
}
async function key(p, element) {
  await expect(element).toBeEnabled();
  await element.focus();
  await expect(element).toBeFocused();
  await p.keyboard.press('Shift+Tab');
  await expect(element).not.toBeFocused();
  await p.keyboard.press('Tab');
  await expect(element).toBeFocused();
  await p.keyboard.press('Enter');
}
async function api(p, method, suffix, data, status = 200) {
  report.requests.push({ path: '/api/v1/' + suffix.split('?')[0], method: method.toUpperCase() });
  const r = await p.request[method](origin + '/api/v1/' + suffix, { data });
  report.network.push({
    path: '/api/v1/' + suffix.split('?')[0],
    method: method.toUpperCase(),
    status: r.status(),
  });
  expect(r.status()).toBe(status);
  return status === 204 ? null : r.json();
}
async function login(p, target) {
  await p.goto(origin + target);
  await expect(p).toHaveURL(/\/login/);
  await p.locator('#email').fill(credentials.email);
  await p.locator('#password').fill(credentials.password);
  await key(p, p.getByRole('button', { name: 'Sign in', exact: true }));
  await expect(p).toHaveURL(origin + target);
  expect((await api(p, 'get', 'auth/me')).id).toBe(ids.owner);
}
async function proof(command) {
  // Separate Node/Python process and fresh read-only connection, not the page's cached API data.
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['qa/persisted-handoff-session.mjs', command, folder], {
      env: process.env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', () => {});
    child.stderr.on('data', () => {});
    child.once('error', () => reject(Error('GOAL_PROBE_LAUNCH_FAILED')));
    child.once('close', (code) => (code === 0 ? resolve() : reject(Error('GOAL_PROBE_FAILED'))));
  });
}
function assertNoFallback(start, id) {
  const requests = report.requests
    .slice(start)
    .filter((r) => r.path.startsWith('/api/v1/commerce-journeys/'));
  expect(requests.length).toBeGreaterThan(0);
  for (const r of requests) expect(r.path).toBe('/api/v1/commerce-journeys/' + id);
}
async function selected(p, goal) {
  await expect(p).toHaveURL(origin + `/intelligence/business-agent?goal_id=${goal.id}`);
  await expect(p.locator('.goal-card h3')).toHaveText(goal.payload.raw_goal);
  const panel = p.locator('app-commerce-journey-context');
  await expect(panel.getByRole('group', { name: 'Active goal context' })).toContainText(
    goal.payload.structured_goal.marketplace,
  );
  const links = panel.locator('a[href*="/intelligence/business-agent?"]');
  await expect(links).toHaveCount(4);
  for (const link of await links.all())
    expect(new URL(await link.getAttribute('href'), origin).searchParams.get('goal_id')).toBe(
      goal.id,
    );
  const projection = (await api(p, 'get', 'commerce-journeys/' + goal.id)).journey;
  expect(projection.id).toBe(goal.id);
  expect(projection.goal_id).toBe(goal.id);
  expect(projection.context.values).toEqual(goal.payload.structured_goal.commerce_context);
  expect(projection.next_action.entity_id).toBe(goal.id);
  expect(projection.next_action.code).toBe('REVIEW_PLAN');
  const stored = await api(p, 'get', 'intelligence/business-agent/goals/' + goal.id);
  for (const k of [
    'marketplace',
    'category',
    'capital',
    'currency',
    'supplier_price',
    'constraints',
    'commerce_context',
  ])
    expect(stored.structured_goal[k]).toEqual(goal.payload.structured_goal[k]);
  return panel;
}
try {
  const desktop = await context(1440),
    p = desktop.p;
  await check(
    continuation
      ? 'same-run continuation: real fresh login to the independently verified existing owner'
      : 'real setup creates one synthetic owner; setup cookie is replaced by real login',
    async () => {
      if (continuation) {
        await proof('goal-readback');
        await fs.copyFile(
          path.join(folder, 'readback-proof.json'),
          path.join(folder, 'continuation-preflight-proof.json'),
          constants.COPYFILE_EXCL,
        );
        await login(p, '/intelligence/research');
        return;
      }
      await p.goto(origin + '/setup');
      await p.locator('#full-name').fill('[QA SYNTHETIC] Two Goal Owner');
      await p.locator('#email').fill(credentials.email);
      await p.locator('#password').fill(credentials.password);
      await p.locator('#confirmation').fill(credentials.password);
      await key(p, p.getByRole('button', { name: 'Create owner', exact: true }));
      await expect(p).toHaveURL(/\/dashboard/);
      ids.owner = (await api(p, 'get', 'auth/me')).id;
      await save();
      await key(p, p.getByRole('button', { name: 'Log out', exact: true }));
      await expect(p).toHaveURL(/\/login/);
      await login(p, '/intelligence/research');
    },
  );
  await check(
    continuation
      ? 'same two goals preserved; original baseline proves A older and B initially active'
      : 'two canonical synthetic goals created sequentially; B is genuinely newer/active',
    async () => {
      const policy = await api(p, 'get', 'intelligence/external/policy');
      expect(policy.mode).toBe('DISABLED');
      expect(policy.kill_switch).toBe(true);
      if (continuation) {
        for (const g of ids.goals)
          expect((await api(p, 'get', 'intelligence/business-agent/goals/' + g.id)).id).toBe(g.id);
        const previous = JSON.parse(
          await fs.readFile(path.join(folder, 'goal-browser-report.attempt-1.json'), 'utf8'),
        );
        expect(previous.checks[1].status).toBe('PASS');
        report.initial_newer_active_evidence =
          'goal-browser-report.attempt-1.json / baseline-proof.json';
        return;
      }
      for (const payload of syntheticGoalSpecs(session.token)) {
        const goal = await api(p, 'post', 'intelligence/business-agent/goals', payload, 201);
        ids.goals.push({ id: goal.id, payload, created_at: goal.created_at });
        await save();
      }
      expect(ids.goals[0].id).not.toBe(ids.goals[1].id);
      expect(Date.parse(ids.goals[0].created_at)).toBeLessThan(Date.parse(ids.goals[1].created_at));
      expect((await api(p, 'get', 'commerce-journeys/active')).journey.goal_id).toBe(
        ids.goals[1].id,
      );
      await proof('goal-baseline');
    },
  );
  for (const width of [1440, 390]) {
    let run = width === 1440 ? desktop : await context(width);
    const p = run.p,
      a = ids.goals[0],
      b = ids.goals[1];
    if (width === 390) await login(p, '/intelligence/research');
    await check(
      `${width}: My Research keyboard selects older A while B exists; all guidance and navigation stay scoped`,
      async () => {
        await p.goto(origin + '/intelligence/research');
        const start = report.requests.length;
        await key(
          p,
          p
            .getByRole('article')
            .filter({ has: p.getByRole('heading', { name: a.payload.raw_goal, exact: true }) })
            .getByRole('link', { name: 'Open goal, plan and research', exact: true }),
        );
        const panel = await selected(p, a);
        await expect(panel).not.toContainText(b.payload.structured_goal.marketplace);
        await key(p, panel.locator('app-commerce-next-action a'));
        await selected(p, a);
        await p.reload();
        await selected(p, a);
        assertNoFallback(start, a.id);
        await panel.screenshot({ path: path.join(folder, `${width}-selected-older-goal.png`) });
      },
    );
    await check(
      `${width}: confirmation is exact A context, not a commercial approval; persisted API refetch`,
      async () => {
        const panel = p.locator('app-commerce-journey-context');
        if (width === 1440 && !continuation) {
          const waiting = p.waitForResponse(
            (r) =>
              r.request().method() === 'POST' &&
              new URL(r.url()).pathname ===
                `/api/v1/commerce-journeys/${a.id}/context-confirmation`,
          );
          waiting.catch(() => {});
          await key(p, panel.getByRole('button', { name: 'Confirm goal context', exact: true }));
          const response = await waiting;
          expect(response.status()).toBe(200);
          const value = await response.json();
          expect(value.journey.goal_id).toBe(a.id);
          expect(value.confirmed).toBe(true);
          await expect(panel).toContainText('Goal context confirmed.');
        }
        await p.reload();
        await selected(p, a);
        await expect(
          panel.getByRole('button', { name: 'Confirm goal context', exact: true }),
        ).toHaveCount(0);
        expect(
          (await api(p, 'get', 'commerce-journeys/' + b.id)).journey.context_confirmation.required,
        ).toBe(true);
      },
    );
    await check(
      `${width}: missing and invalid references never substitute any saved goal`,
      async () => {
        const missing = crypto.randomUUID();
        expect(ids.goals.some((g) => g.id === missing)).toBe(false);
        const start = report.requests.length,
          responses = report.network.length;
        await p.goto(origin + `/intelligence/business-agent?goal_id=${missing}`);
        const panel = p.locator('app-commerce-journey-context');
        await expect(panel.locator('app-error-state')).toBeVisible();
        await expect(panel).toContainText('No different goal');
        await expect(panel.locator('app-commerce-next-action')).toHaveCount(0);
        await expect(
          panel.getByRole('button', { name: 'Confirm goal context', exact: true }),
        ).toHaveCount(0);
        expect(
          report.network
            .slice(responses)
            .some((r) => r.path === `/api/v1/commerce-journeys/${missing}` && r.status === 404),
        ).toBe(true);
        assertNoFallback(start, missing);
        await key(p, panel.getByRole('button', { name: 'Retry journey guidance', exact: true }));
        await expect(panel.locator('app-error-state')).toBeVisible();
        assertNoFallback(start, missing);
        await panel.screenshot({ path: path.join(folder, `${width}-missing-goal.png`) });
        const invalidStart = report.requests.length;
        await p.goto(origin + '/intelligence/business-agent?goal_id=not-a-uuid');
        await expect(panel.locator('app-error-state')).toBeVisible();
        expect(
          report.requests
            .slice(invalidStart)
            .filter((r) => r.path.startsWith('/api/v1/commerce-journeys/')),
        ).toEqual([]);
        await key(
          p,
          panel.getByRole('link', { name: 'Choose a saved research goal', exact: true }),
        );
        await expect(p).toHaveURL(origin + '/intelligence/research');
      },
    );
    await check(
      `${width}: real logout makes A inaccessible; fresh context sign-in restores URL scope plus saved values`,
      async () => {
        const target = `/intelligence/business-agent?goal_id=${a.id}`;
        await p.goto(origin + target);
        await selected(p, a);
        const logout = p.getByRole('button', { name: 'Log out', exact: true });
        if (await logout.isVisible()) {
          const loggedOut = p.waitForResponse(
            (r) =>
              r.request().method() === 'POST' &&
              new URL(r.url()).pathname === '/api/v1/auth/logout',
          );
          loggedOut.catch(() => {});
          await key(p, logout);
          expect((await loggedOut).status()).toBe(204);
          await expect(p).toHaveURL(/\/login/);
          report.reconstruction.push({ width, logout: 'KEYBOARD_UI' });
        } else {
          report.limits.push({
            width,
            id: 'GOAL-REPLAY-MOBILE-LOGOUT-UI',
            status: 'NOT_AVAILABLE',
            reason:
              'Sidebar logout is hidden below 700px; real logout API used, not a keyboard UI pass',
          });
          await api(p, 'post', 'auth/logout', {}, 204);
        }
        await api(p, 'get', 'auth/me', undefined, 401);
        await api(p, 'get', 'commerce-journeys/' + a.id, undefined, 401);
        await p.goto(origin + target);
        await expect(p).toHaveURL(/\/login/);
        await expect(p.locator('app-commerce-journey-context')).toHaveCount(0);
        await run.c.close();
        const fresh = await context(width);
        const start = report.requests.length;
        await login(fresh.p, target);
        const panel = await selected(fresh.p, a);
        await fresh.p.reload();
        await selected(fresh.p, a);
        assertNoFallback(start, a.id);
        const projection = (await api(fresh.p, 'get', 'commerce-journeys/' + a.id)).journey;
        expect(projection.context_confirmation.required).toBe(false);
        report.reconstruction.push({
          width,
          authentication: 'REAL_LOGIN_NEW_CONTEXT_NO_STORAGE_STATE',
          url_restored: { goal_id: a.id },
          database_expected: { goal_id: a.id, context: projection.context.values, confirmed: true },
          database_independent_proof: 'PENDING_FINAL_READBACK',
        });
        await panel.screenshot({ path: path.join(folder, `${width}-fresh-login.png`) });
        await fresh.p.addScriptTag({
          path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
        });
        const axe = await panel.evaluate(async (el) => {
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
        report.axe.push({ width, ...axe });
        expect(axe.violations).toEqual([]);
        expect(
          await fresh.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        ).toBe(true);
        await api(fresh.p, 'post', 'auth/logout', {}, 204);
        await fresh.c.close();
      },
    );
  }
  await check(
    'independent final PostgreSQL proof preserves exact identities and B; only A confirmation changed',
    async () => {
      await proof('goal-readback');
      expect(
        (await fs.readFile(path.join(folder, 'readback-proof.json'), 'utf8')).length,
      ).toBeGreaterThan(0);
    },
  );
  expect(report.external_requests).toEqual([]);
  expect(report.page_errors).toEqual([]);
  report.status = 'PASS_SCOPED_AUTH_AND_PERSISTENCE_PENDING_CLEANUP';
} catch (e) {
  report.status = 'FAIL';
  report.safe_error = 'GOAL_REPLAY_ASSERTION_OR_SETUP_FAILED';
  report.failure_locations = [
    ...(e.stack || '').matchAll(/persisted-goal-guidance-browser\.mjs:(\d+):(\d+)/g),
  ].map((m) => ({
    file: 'persisted-goal-guidance-browser.mjs',
    line: Number(m[1]),
    column: Number(m[2]),
  }));
  if (
    current &&
    !current.isClosed() &&
    !/\/(login|setup)(?:\?|$)/.test(new URL(current.url()).pathname)
  )
    await current
      .screenshot({ path: path.join(folder, 'goal-failure.png'), fullPage: true })
      .catch(() => {});
  else report.credential_screen_capture_omitted = true;
} finally {
  await browser.close();
  report.browser_closed = true;
  report.passed = report.checks.filter((x) => x.status === 'PASS').length;
  report.failed = report.checks.filter((x) => x.status === 'FAIL').length;
  await fs.writeFile(
    path.join(folder, 'goal-browser-report.json'),
    JSON.stringify(report, null, 2),
  );
  console.log(
    JSON.stringify({
      status: report.status,
      passed: report.passed,
      failed: report.failed,
      limits: report.limits.length,
    }),
  );
  if (report.status === 'FAIL') process.exitCode = 1;
}
