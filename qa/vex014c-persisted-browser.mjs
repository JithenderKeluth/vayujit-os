// Real cookies/authentication and production HTTP APIs on the one guarded QA DB.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
const expect = baseExpect.configure({ timeout: 20000 });
const folder = path.resolve(process.argv[2] || '');
const apiPort = Number(process.argv[3]);
const token = path.basename(folder);
const attempt = process.env.QA_VEX014C_ATTEMPT || '1';
const launchOnly = process.argv[4];
if (launchOnly && !['--launch-only-original', '--launch-only-corrected'].includes(launchOnly))
  throw Error('EXACT_LAUNCH_PROBE_REQUIRED');
const reportFile = launchOnly ? launchOnly.slice(2) + '.json' : 'persisted-browser-report.json';
const evidenceFolder = process.argv[5] ? path.resolve(process.argv[5]) : folder;
if (evidenceFolder !== folder) {
  const nonce = path.basename(evidenceFolder);
  if (
    !launchOnly ||
    !/^[a-f0-9]{16}$/.test(nonce) ||
    evidenceFolder !== path.resolve('tmp/qa-vex014c-preflight', nonce)
  )
    throw Error('EXACT_PREFLIGHT_OUTPUT_REQUIRED');
  await fs.access(evidenceFolder);
  try {
    await fs.access(path.join(evidenceFolder, reportFile));
    throw Error('PREFLIGHT_PROOF_ALREADY_EXISTS');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
}
function browserOptions(width) {
  return {
    viewport: { width, height: width === 390 ? 844 : 1000 },
    isMobile: width === 390,
    hasTouch: width === 390,
    serviceWorkers: 'block',
  };
}
if (!/^[1-3]$/.test(attempt)) throw Error('BOUNDED_ATTEMPT_REQUIRED');
if (
  !/^[a-f0-9]{16}$/.test(token) ||
  folder !== path.resolve('tmp/qa-vex014c-postgres', token) ||
  !Number.isInteger(apiPort) ||
  apiPort < 1 ||
  apiPort > 65535
)
  throw Error('EXACT_REPLAY_SCOPE_REQUIRED');
const session = JSON.parse(await fs.readFile(path.join(folder, 'session.json'), 'utf8'));
if (
  session.purpose !== 'VEX014C' ||
  session.token !== token ||
  session.instance_id !== '389b97d2-a4cd-4d9b-972e-6bb2bf5785eb'
)
  throw Error('ATTESTED_SESSION_REQUIRED');
const ids = JSON.parse(await fs.readFile(path.join(folder, 'fixture-ids.json'), 'utf8'));
const root = path.resolve('tmp/qa-vex014c-build/browser');
await fs.access(path.join(root, 'index.html'));
const report = {
  status: 'RUNNING',
  scope: launchOnly
    ? 'LAUNCH_AND_CONTEXTS_ONLY_NO_API_OR_DATABASE_REQUESTS'
    : 'REAL_APPLICATION_AUTH_HTTP_AND_POSTGRESQL; NO_MOCK_RESPONSES',
  launch_contexts: [],
  checks: [],
  network: [],
  axe: [],
  page_errors: [],
  external_requests: [],
  reconstruction: [],
  cleanup: {},
  trace: 'NOT_CAPTURED_TO_AVOID_SESSION_COOKIE_OR_LOGIN_SECRET_PERSISTENCE',
};
const expected = [];
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname.startsWith('/api/')) {
      const safePost =
        ['/api/v1/auth/login', '/api/v1/auth/logout'].includes(u.pathname) ||
        /^\/api\/v1\/intelligence\/sourcing\/rfqs\/[a-f0-9-]{36}\/comparisons$/.test(u.pathname);
      if (req.method !== 'GET' && !(req.method === 'POST' && safePost))
        return res.writeHead(403).end();
      const proxy = http.request(
        {
          host: '127.0.0.1',
          port: apiPort,
          path: req.url,
          method: req.method,
          headers: { ...req.headers, origin: 'http://127.0.0.1:4200' },
        },
        (r) => {
          report.network.push({ path: u.pathname, method: req.method, status: r.statusCode });
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
        },
      );
      proxy.on('error', () => res.writeHead(502).end());
      req.pipe(proxy);
      return;
    }
    if (req.method !== 'GET') return res.writeHead(403).end();
    const file = path.resolve(root, '.' + decodeURIComponent(u.pathname));
    if (file !== root && !file.startsWith(root + path.sep)) return res.writeHead(403).end();
    const target = await fs
      .stat(file)
      .then((x) => (x.isFile() ? file : path.join(root, 'index.html')))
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
            '.ico': 'image/x-icon',
          }[path.extname(target)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      })
      .end(await fs.readFile(target));
  } catch {
    if (!res.headersSent) res.writeHead(500).end();
    else res.destroy();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const webPort = server.address().port,
  origin = `http://127.0.0.1:${webPort}`;
let browser;
const persist = () =>
  fs.writeFile(path.join(evidenceFolder, reportFile), JSON.stringify(report, null, 2));
async function absent(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: '127.0.0.1', port });
    s.on('connect', () => {
      s.destroy();
      resolve(false);
    });
    s.on('error', (e) => resolve(e.code === 'ECONNREFUSED'));
    s.setTimeout(1500, () => {
      s.destroy();
      resolve(false);
    });
  });
}
try {
  report.stage = 'BROWSER_LAUNCH';
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
  });
  report.browser = browser.version();
  if (launchOnly) {
    for (const width of [1440, 390]) {
      const context = await browser.newContext(browserOptions(width));
      try {
        report.stage = width === 390 ? 'MOBILE_CONTEXT_PREFLIGHT' : 'DESKTOP_CONTEXT_PREFLIGHT';
        const page = await context.newPage();
        await page.setContent('<button type="button">Isolated launch probe only</button>');
        await page.getByRole('button').focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        const observation = {
          width,
          ...browserOptions(width),
          observed_viewport: page.viewportSize(),
          observed_touch: await page.evaluate(() => navigator.maxTouchPoints > 0),
          keyboard_focus: await page
            .getByRole('button')
            .evaluate((el) => el === document.activeElement),
          status: 'FAIL',
        };
        report.launch_contexts.push(observation);
        await expect(page.getByRole('button')).toBeFocused();
        expect(page.viewportSize()).toEqual(browserOptions(width).viewport);
        // Windows may expose native touch on a desktop/hybrid device even when
        // mobile emulation is off. Only mobile requires positive touch support.
        if (width === 390) expect(observation.observed_touch).toBe(true);
        observation.status = 'PASS';
      } finally {
        await context.close();
      }
    }
  }
  report.stage = 'AUTHENTICATED_REPLAY';
  for (const width of launchOnly ? [] : [1440, 390]) {
    let context = await browser.newContext(browserOptions(width));
    async function newPage() {
      await context.route('**/*', (r) =>
        new URL(r.request().url()).origin === origin
          ? r.continue()
          : (report.external_requests.push('NON_QA_ORIGIN_BLOCKED'), r.abort()),
      );
      const p = await context.newPage();
      p.on('pageerror', (e) => report.page_errors.push({ type: e.name }));
      return p;
    }
    let p = await newPage();
    const route = `/intelligence/sourcing?opportunity_id=${ids.opportunity}&rfq_id=${ids.rfq}`;
    const frozen = () => p.getByRole('region', { name: 'Frozen saved comparison', exact: true });
    async function key(el) {
      await expect(el).toBeEnabled();
      await el.focus();
      await p.keyboard.press('Shift+Tab');
      await p.keyboard.press('Tab');
      await expect(el).toBeFocused();
      await p.keyboard.press('Enter');
    }
    async function api(method, suffix, data, status = 200) {
      const r = await p.request[method](origin + '/api/v1/' + suffix, { data });
      expect(r.status()).toBe(status);
      return status === 204 ? null : r.json();
    }
    async function check(name, fn) {
      try {
        await fn();
        report.checks.push({ width, name, status: 'PASS' });
      } catch (e) {
        report.checks.push({ width, name, status: 'FAIL', exception_type: e.constructor.name });
        await p
          .screenshot({
            path: path.join(folder, `attempt-${attempt}-${width}-persisted-failure.png`),
            fullPage: true,
          })
          .catch(() => {});
        throw e;
      } finally {
        await persist();
      }
    }
    async function login() {
      await p.goto(origin + '/login?returnUrl=' + encodeURIComponent(route));
      await p.locator('#email').fill(process.env.QA_VEX014C_BROWSER_EMAIL);
      await p.locator('#password').fill(process.env.QA_VEX014C_BROWSER_PASSWORD);
      await key(p.getByRole('button', { name: 'Sign in', exact: true }));
      await p.waitForURL('**/intelligence/sourcing?**');
      await expect(
        p.getByRole('button', { name: 'Review quote comparability', exact: true }),
      ).toBeEnabled();
    }
    async function open(id) {
      await p.locator('[name="saved-comparison-id"]').fill(id);
      await key(p.getByRole('button', { name: 'Open saved comparison', exact: true }));
      await expect(frozen()).toContainText(id);
    }
    try {
      await check('real sign-in protects exact Product/opportunity/RFQ route', async () => {
        await p.goto(origin + route);
        await expect(p).toHaveURL(/\/login/);
        await login();
        expect(new URL(p.url()).searchParams.get('rfq_id')).toBe(ids.rfq);
        expect((await api('get', 'auth/me')).id).toBe(ids.owner);
      });
      let old;
      await check(
        'old persisted comparison remains frozen and stale after quote revision',
        async () => {
          old = await api('get', 'intelligence/sourcing/comparison-snapshots/' + ids.snapshot);
          expect(old.freshness.status).toBe('STALE');
          await open(ids.snapshot);
          await expect(frozen()).toContainText(ids.product);
          await expect(frozen()).toContainText('STALE');
          expected.push({ id: old.id, payload: old.payload });
        },
      );
      let child;
      await check(
        'keyboard explicit recompute then reviewed save creates a distinct linked snapshot',
        async () => {
          await key(
            frozen().getByRole('button', { name: 'Recompute as a new comparison', exact: true }),
          );
          const wait = p.waitForResponse(
            (r) =>
              r.request().method() === 'POST' && r.url().endsWith(`/rfqs/${ids.rfq}/comparisons`),
          );
          await key(p.getByRole('button', { name: 'Save reviewed comparison', exact: true }));
          const r = await wait;
          expect(r.status()).toBe(201);
          child = await r.json();
          expect(child.recompute_of).toBe(ids.snapshot);
          expect(child.product_id).toBe(ids.product);
          expect(child.rfq_id).toBe(ids.rfq);
          expect(child.id).not.toBe(old.id);
          await expect(frozen()).toContainText(child.id);
          expected.push({ id: child.id, payload: child.payload });
          expect(
            (await api('get', 'intelligence/sourcing/comparison-snapshots/' + old.id)).payload,
          ).toEqual(old.payload);
        },
      );
      await check(
        'reload preserves URL context and exact history version reads PostgreSQL',
        async () => {
          await p.reload();
          await expect(
            p.getByRole('button', { name: 'Load saved comparison history', exact: true }),
          ).toBeEnabled();
          await key(p.getByRole('button', { name: 'Load saved comparison history', exact: true }));
          await key(
            p.getByRole('button', { name: `Open saved version ${child.version}`, exact: true }),
          );
          await expect(frozen()).toContainText(child.id);
          expect(
            (await api('get', 'intelligence/sourcing/comparison-snapshots/' + child.id)).payload,
          ).toEqual(child.payload);
        },
      );
      await check('missing snapshot never substitutes another version', async () => {
        const missing = '00000000-0000-4000-8000-000000000099';
        await p.locator('[name="saved-comparison-id"]').fill(missing);
        await key(p.getByRole('button', { name: 'Open saved comparison', exact: true }));
        await expect(p.getByText(/That saved comparison is unavailable/)).toBeVisible();
        await expect(frozen()).toHaveCount(0);
        await open(child.id);
      });
      await check('frozen history keyboard and axe retain advisory HUMAN boundary', async () => {
        await expect(frozen()).toContainText(/not.*(?:approval|authorization)|HUMAN/i);
        await frozen().scrollIntoViewIfNeeded();
        await p.screenshot({
          path: path.join(folder, `attempt-${attempt}-${width}-persisted-snapshot.png`),
          fullPage: true,
        });
        await p.addScriptTag({
          path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
        });
        const a = await p.evaluate(async () => {
          const x = await window.axe.run('[aria-label="Frozen saved comparison"]', {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          });
          return {
            violations: x.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              targets: v.nodes.map((n) => n.target),
            })),
            incomplete: x.incomplete.map((v) => ({
              id: v.id,
              targets: v.nodes.map((n) => n.target),
            })),
          };
        });
        report.axe.push({ width, ...a });
        expect(a.violations).toEqual([]);
      });
      await check(
        'real API logout204 revokes old session and fresh browser sign-in reconstructs exact history',
        async () => {
          const cookies = await context.cookies();
          await api('post', 'auth/logout', {}, 204);
          await api(
            'get',
            'intelligence/sourcing/comparison-snapshots/' + child.id,
            undefined,
            401,
          );
          const revoked = await p.request.get(
            origin + '/api/v1/intelligence/sourcing/comparison-snapshots/' + child.id,
            { headers: { Cookie: cookies.map((c) => `${c.name}=${c.value}`).join('; ') } },
          );
          expect(revoked.status()).toBe(401);
          await context.close();
          context = await browser.newContext(browserOptions(width));
          p = await newPage();
          await login();
          await open(child.id);
          expect(
            (await api('get', 'intelligence/sourcing/comparison-snapshots/' + child.id)).payload,
          ).toEqual(child.payload);
          report.reconstruction.push({
            width,
            snapshot: child.id,
            product: child.product_id,
            rfq: child.rfq_id,
            url_context: 'OPPORTUNITY_AND_RFQ',
            persisted: 'SNAPSHOT_BODY_FROM_POSTGRESQL',
            login: 'REAL_FRESH_CONTEXT',
          });
        },
      );
    } finally {
      await context.close();
    }
  }
  expect(report.page_errors).toEqual([]);
  expect(report.external_requests).toEqual([]);
  if (!launchOnly)
    await fs.writeFile(
      path.join(folder, 'browser-expected-snapshots.json'),
      JSON.stringify(expected, null, 2),
    );
  report.status = launchOnly ? 'LAUNCH_ONLY_PASS_NO_DATABASE_REQUESTS' : 'PASS';
} catch (e) {
  report.status = 'FAIL';
  report.exception_type = e.constructor.name;
  report.safe_classification =
    report.stage === 'BROWSER_LAUNCH'
      ? /distribution.*not found|executable.*exist/i.test(e.message)
        ? 'CHROME_INSTALL_DISCOVERY_FAILED'
        : /EPERM|EACCES|Access is denied/i.test(e.message)
          ? 'CHROME_PROCESS_ACCESS_DENIED'
          : 'CHROME_LAUNCH_FAILED'
      : 'BROWSER_ASSERTION_OR_TRANSPORT_FAILED';
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await new Promise((r) => server.close(r));
  report.cleanup = {
    browser_closed: true,
    proxy_closed: true,
    web_port: webPort,
    api_port: apiPort,
    web_endpoint_absent: await absent(webPort),
  };
  await persist();
  console.log(
    JSON.stringify({
      status: report.status,
      passed: report.checks.filter((x) => x.status === 'PASS').length,
      failed: report.checks.filter((x) => x.status === 'FAIL').length,
      web_port: webPort,
    }),
  );
}
