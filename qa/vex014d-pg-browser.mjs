// Real application auth and HTTP, no fixture responses. Launch-only performs NO app request.
import fs from 'node:fs/promises';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import {
  browserOptions,
  exactFolder,
  INSTANCE,
  PURPOSE,
  allowedRequest,
  scaledTotal,
  contextVersion,
} from './vex014d-pg-profile.mjs';
const expect = baseExpect.configure({ timeout: 20000 }),
  launchOnly = process.argv[2] === '--launch-only';
const { folder, token } = exactFolder(process.argv[3], launchOnly ? 'preflight' : 'postgres');
const apiPort = Number(process.argv[4]);
if (!launchOnly && (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535))
  throw Error('EXACT_QA_API_PORT_REQUIRED');
if (!launchOnly) {
  const s = JSON.parse(await fs.readFile(path.join(folder, 'session.json')));
  if (
    s.purpose !== PURPOSE ||
    s.token !== token ||
    s.instance_id !== INSTANCE ||
    s.api_port !== apiPort
  )
    throw Error('ATTESTED_D_SESSION_REQUIRED');
}
const output = path.join(
  folder,
  launchOnly ? 'launch-proof.json' : 'persisted-browser-report.json',
);
try {
  await fs.access(output);
  throw Error('EVIDENCE_ALREADY_EXISTS');
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
const report = {
  status: 'RUNNING',
  scope: launchOnly
    ? 'PYTHON_NODE_CHROME_NO_APPLICATION_OR_DATABASE'
    : 'REAL_AUTH_APPLICATION_HTTP_POSTGRESQL_INTENDED_NO_MOCKS',
  contexts: [],
  checks: [],
  network: [],
  axe: [],
  external: [],
  page_errors: [],
  cleanup: {},
  trace: 'NOT_CAPTURED_NO_AUTH_SECRETS',
};
const expected = { inputs: [], snapshots: [], calculations: [], comparisons: [], races: [] };
const runKey = token + '-' + Date.now();
function safeFailure(error) {
  const location = String(error.stack || '').match(/vex014d-pg-browser\.mjs:(\d+):(\d+)/);
  return {
    exception_type: error.constructor.name,
    source_line: location ? Number(location[1]) : null,
    matcher: error.matcherResult?.name || null,
  };
}
const root = path.resolve('tmp/qa-vex014d-build/browser');
let browser, server;
const persist = () => fs.writeFile(output, JSON.stringify(report, null, 2));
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
  if (!launchOnly) {
    await fs.access(path.join(root, 'index.html'));
    server = http.createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        if (u.pathname.startsWith('/api/')) {
          if (!allowedRequest(req.method, u.pathname)) return res.writeHead(403).end();
          const proxy = http.request(
            {
              host: '127.0.0.1',
              port: apiPort,
              path: req.url,
              method: req.method,
              headers: { ...req.headers, origin: 'http://127.0.0.1:4200' },
            },
            (r) => {
              report.network.push({ method: req.method, path: u.pathname, status: r.statusCode });
              res.writeHead(r.statusCode, r.headers);
              r.pipe(res);
            },
          );
          proxy.on('error', () => {
            if (!res.headersSent) res.writeHead(502).end();
            else res.destroy();
          });
          req.pipe(proxy);
          return;
        }
        if (req.method !== 'GET') return res.writeHead(403).end();
        const file = path.resolve(root, '.' + decodeURIComponent(u.pathname));
        if (file !== root && !file.startsWith(root + path.sep)) return res.writeHead(403).end();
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
  }
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
  });
  report.browser = browser.version();
  if (launchOnly) {
    for (const width of [1440, 390]) {
      const c = await browser.newContext(browserOptions(width));
      try {
        const p = await c.newPage();
        await p.setContent('<button type="button">Isolated launch only</button>');
        await p.getByRole('button').focus();
        await p.keyboard.press('Shift+Tab');
        await p.keyboard.press('Tab');
        await expect(p.getByRole('button')).toBeFocused();
        expect(p.viewportSize()).toEqual(browserOptions(width).viewport);
        const touch = await p.evaluate(() => navigator.maxTouchPoints > 0);
        if (width === 390) expect(touch).toBe(true);
        report.contexts.push({
          width,
          ...browserOptions(width),
          observed_touch: touch,
          keyboard_focus: true,
          status: 'PASS',
        });
      } finally {
        await c.close();
      }
    }
  } else {
    const origin = `http://127.0.0.1:${server.address().port}`;
    report.cleanup.web_port = server.address().port;
    let graph;
    try {
      graph = JSON.parse(await fs.readFile(path.join(folder, 'fixture-ids.json')));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
    for (const width of [1440, 390]) {
      let context = await browser.newContext(browserOptions(width)),
        p;
      const newPage = async () => {
        await context.route('**/*', (r) =>
          new URL(r.request().url()).origin === origin
            ? r.continue()
            : (report.external.push('NON_QA_ORIGIN_BLOCKED'), r.abort()),
        );
        const page = await context.newPage();
        page.on('pageerror', (e) => report.page_errors.push(e.name));
        return page;
      };
      p = await newPage();
      async function api(method, suffix, data, status = 200) {
        const r = await p.request[method](origin + '/api/v1/' + suffix, { data });
        expect(r.status()).toBe(status);
        return status === 204 ? null : r.json();
      }
      const post = (suffix, data) => api('post', suffix, data, 201);
      async function key(el, key = 'Enter') {
        await expect(el).toBeEnabled();
        await el.focus();
        await p.keyboard.press('Shift+Tab');
        await p.keyboard.press('Tab');
        await expect(el).toBeFocused();
        await p.keyboard.press(key);
      }
      async function check(id, fn) {
        try {
          await fn();
          report.checks.push({ width, id, status: 'PASS' });
        } catch (e) {
          report.checks.push({ width, id, status: 'FAIL', ...safeFailure(e) });
          await p
            .screenshot({ path: path.join(folder, `${width}-${id}-failure.png`), fullPage: true })
            .catch(() => {});
          throw e;
        } finally {
          await fs.writeFile(
            path.join(folder, 'browser-expected-linkage.json'),
            JSON.stringify(expected, null, 2),
          );
          await persist();
        }
      }
      try {
        if (!graph) {
          await api(
            'post',
            'auth/setup-owner',
            {
              full_name: 'QA SYNTHETIC VEX014D',
              email: process.env.QA_VEX014D_BROWSER_EMAIL,
              password: process.env.QA_VEX014D_BROWSER_PASSWORD,
              password_confirmation: process.env.QA_VEX014D_BROWSER_PASSWORD,
            },
            201,
          );
          await post('brands', { name: 'QA SYNTHETIC VEX014D' });
          const product = await post('products', {
            name: 'QA SYNTHETIC linkage product',
            product_type: 'physical',
            description: 'Synthetic offline QA only; prices unknown, not for sale.',
          });
          const op = await post('intelligence/product-opportunities', {
            name: 'QA SYNTHETIC linkage opportunity',
            description: 'Manually recorded synthetic context; not live product evidence.',
            product_id: product.id,
            category: 'QA synthetic',
            target_marketplace: 'AMAZON_IN',
            target_region: 'IN',
            origin: 'manual',
            notes: 'DETERMINISTIC_TEST / SYNTHETIC',
            idempotency_key: token + '-op',
          });
          const research = await api('post', 'intelligence/suppliers/research', {
            product_opportunity_id: op.id,
            mode: 'LOCAL_FIXTURE',
            max_candidates: 1,
            idempotency_key: token + '-research',
          });
          expect(research.external_calls).toBe(false);
          const projection = await api(
            'get',
            'intelligence/suppliers/research-results?opportunity_id=' + op.id,
          );
          expect(projection.execution_mode).toBe('DISABLED');
          expect(projection.suppliers).toHaveLength(1);
          const canonical = projection.suppliers[0];
          expect(canonical.freshness.sources.every((s) => s.synthetic === true)).toBe(true);
          const supplier = canonical.identity.supplier_ids[0];
          const other = await post('intelligence/suppliers/manual', {
            display_name: 'QA SYNTHETIC second supplier',
            supplier_type: 'manufacturer',
            country_code: 'IN',
            country: 'India',
            provenance: 'Synthetic unverified offline fixture',
          });
          const requirement = (
            await post('intelligence/sourcing/requirements', {
              product_id: product.id,
              idempotency_key: token + '-req',
              payload: { target_quantity: '100', target_unit: 'PIECE' },
            })
          ).requirement;
          const rfq = (
            await post('intelligence/sourcing/rfqs', {
              requirement_id: requirement.id,
              requirement_version: 1,
              title: 'QA SYNTHETIC local terms',
              supplier_ids: [supplier, other.id],
              idempotency_key: token + '-rfq',
            })
          ).rfq;
          const terms = {
            unit: 'PIECE',
            pack_size: 1,
            pricing: 'TIERS',
            price_tiers: [
              { quantity: 100, amount: '10.1001' },
              { quantity: 500, amount: '8.0000' },
            ],
            freight: 'EXCLUDED',
            incoterm: 'EXW',
            delivery_basis: 'QA SYNTHETIC pickup',
            lead_time_days: 5,
            source_note: 'Synthetic unverified source quote',
          };
          const body = {
            rfq_id: rfq.id,
            currency: 'INR',
            unit_price: '12345678901234.5678',
            moq: 50,
            valid_until: new Date(Date.now() + 86400000).toISOString(),
            commercial_terms: terms,
            expected_previous_version: 0,
            evidence_refs: ['synthetic:offline-quote'],
          };
          for (const [i, sid] of [supplier, other.id].entries())
            await post('intelligence/sourcing/quotes', {
              ...body,
              supplier_id: sid,
              quote_reference: 'SYNTHETIC-' + i,
              idempotency_key: token + '-quote-' + i,
            });
          graph = {
            owner: (await api('get', 'auth/me')).id,
            product: product.id,
            opportunity: op.id,
            canonical_supplier: canonical.id,
            supplier,
            rfq: rfq.id,
            quote_body: body,
          };
          await fs.writeFile(path.join(folder, 'fixture-ids.json'), JSON.stringify(graph, null, 2));
          await api('post', 'auth/logout', {}, 204);
        }
        const ctx = (await postAfterLogin()).context;
        async function postAfterLogin() {
          // Authenticate through the actual sign-in UI before any context/import action.
          await p.goto(origin + '/login');
          await p.locator('#email').fill(process.env.QA_VEX014D_BROWSER_EMAIL);
          await p.locator('#password').fill(process.env.QA_VEX014D_BROWSER_PASSWORD);
          await key(p.getByRole('button', { name: 'Sign in', exact: true }));
          await p.waitForURL((u) => !u.pathname.endsWith('/login'));
          return post('intelligence/sourcing-economics/contexts', {
            product_opportunity_id: graph.opportunity,
            canonical_supplier_id: graph.canonical_supplier,
            product_id: graph.product,
            target_quantity: '100',
            quantity_unit: 'PIECE',
            base_currency: 'INR',
            idempotency_key: runKey + '-ctx-' + width,
          });
        }
        const route = `/intelligence/sourcing-economics?opportunity_id=${graph.opportunity}&supplier_id=${graph.canonical_supplier}&economic_context_id=${ctx.id}`;
        const panel = () =>
          p.getByRole('region', { name: 'Recorded quote terms for Economics', exact: true });
        const load = async () => {
          await key(
            panel().getByRole('button', { name: 'Load / refresh input linkage', exact: true }),
          );
          await expect(
            panel().getByText('Linkage has not been checked.', { exact: false }),
          ).toHaveCount(0);
        };
        const compare = async (parent) => {
          const preview = await api('get', `intelligence/sourcing/rfqs/${graph.rfq}/compare`);
          return post(`intelligence/sourcing/rfqs/${graph.rfq}/comparisons`, {
            product_id: graph.product,
            expected_rfq_version: 1,
            expected_evaluation_fingerprint: preview.evaluation_fingerprint,
            idempotency_key: runKey + '-comparison-' + width + '-' + (parent || 'base'),
            recompute_of: parent || null,
          });
        };
        let source = await compare(),
          row = source.payload.projection.recorded_price_comparison.rows.find(
            (r) => r.supplier_id === graph.supplier && r.current && r.eligible,
          ),
          input,
          oldSnapshot,
          oldCalc;
        const review = async (s) => {
          await panel().locator('[name="economic-comparison-id"]').fill(s.id);
          await key(panel().getByRole('button', { name: 'Review recorded source', exact: true }));
          await expect(panel().locator('[name="economic-source-quote"]')).toBeVisible();
        };
        const freezeCalculate = async () => {
          const wait = p.waitForResponse(
            (r) =>
              r.request().method() === 'POST' &&
              r.url().includes(`/sourcing-economics/snapshots?context_id=${ctx.id}`),
          );
          await key(
            p.getByRole('button', { name: 'Freeze immutable input snapshot', exact: true }),
          );
          const response = await wait;
          expect(response.status()).toBe(201);
          const s = (await response.json()).snapshot;
          const calcWait = p.waitForResponse(
            (r) =>
              r.request().method() === 'POST' && r.url().endsWith(`/snapshots/${s.id}/calculate`),
          );
          await key(p.getByRole('button', { name: 'Calculate from snapshot', exact: true }));
          const calcResponse = await calcWait;
          expect(calcResponse.status()).toBe(201);
          const calc = (await calcResponse.json()).calculation;
          const detail = await api(
            'get',
            'intelligence/sourcing-economics/calculations/' + calc.id,
          );
          return { s, detail };
        };
        await check('D-PG-01-REAL-AUTH-EXACT-IMPORT', async () => {
          await p.goto(origin + route);
          await expect(panel()).toBeVisible();
          expect((await api('get', 'auth/me')).id).toBe(graph.owner);
          await load();
          await review(source);
          await panel().locator('[name="economic-source-quote"]').selectOption(row.quote_id);
          await panel().locator('[name="economic-price-override"]').fill('9.25000001');
          await panel()
            .locator('[name="economic-override-reason"]')
            .fill('Explicit SYNTHETIC planning assumption');
          await key(panel().locator('[name="confirm-recorded-input"]'), 'Space');
          await key(
            panel().getByRole('button', { name: 'Record linked economic input', exact: true }),
          );
          await expect(panel().getByRole('status')).toContainText('Linked input saved');
          const d = await api('get', 'intelligence/sourcing-economics/contexts/' + ctx.id);
          expect(d.context.product_id).toBe(graph.product);
          input = d.quotes[0];
          const l = input.metadata_json.recorded_quote_link_v1;
          expect(l.quote_version).toBe(row.version);
          expect(l.comparison_id).toBe(source.id);
          expect(l.original.evidence_refs).toEqual(['synthetic:offline-quote']);
          expect(l.normalized).toEqual(row.normalized);
          expect(l.override.value).toBe('9.25000001');
          expect(l.override.reason).toBe('Explicit SYNTHETIC planning assumption');
          expected.inputs.push(input);
          expected.comparisons.push(source);
          const frozen = await freezeCalculate();
          oldSnapshot = frozen.s;
          oldCalc = frozen.detail;
          expect(oldCalc.exact_amounts.total_included_cost).toBe(scaledTotal('9.25000001', 100));
          expect(oldCalc.exact_amounts.per_unit_cost).toBe('9.25000001');
          expect(oldCalc.calculation.status).toBe('PARTIAL');
          expect(oldCalc.calculation.missing_inputs).toContain('FREIGHT');
          expect(
            oldCalc.breakdown.find(
              (x) => x.category === 'PRODUCT_COST' && x.inclusion_status === 'INCLUDED',
            ).lineage.recorded_quote,
          ).toMatchObject({
            comparison_id: source.id,
            quote_id: row.quote_id,
            quote_version: row.version,
            override: {
              value: '9.25000001',
              reason: 'Explicit SYNTHETIC planning assumption',
              provenance: 'ASSUMED_SELLER_OVERRIDE',
            },
          });
          expected.snapshots.push(oldSnapshot);
          expected.calculations.push(oldCalc);
        });
        await check('D-PG-02-RELOAD-FRESH-LOGIN', async () => {
          await p.reload();
          await expect(panel()).toBeVisible();
          await load();
          expect(new URL(p.url()).searchParams.get('economic_context_id')).toBe(ctx.id);
          await expect(panel()).toContainText(input.id);
          const cookies = await context.cookies();
          await api('post', 'auth/logout', {}, 204);
          await api('get', 'intelligence/sourcing-economics/contexts/' + ctx.id, undefined, 401);
          const revoked = await p.request.get(origin + '/api/v1/auth/me', {
            headers: { Cookie: cookies.map((c) => `${c.name}=${c.value}`).join('; ') },
          });
          expect(revoked.status()).toBe(401);
          await context.close();
          context = await browser.newContext(browserOptions(width));
          p = await newPage();
          await p.goto(origin + '/login?returnUrl=' + encodeURIComponent(route));
          await p.locator('#email').fill(process.env.QA_VEX014D_BROWSER_EMAIL);
          await p.locator('#password').fill(process.env.QA_VEX014D_BROWSER_PASSWORD);
          await key(p.getByRole('button', { name: 'Sign in', exact: true }));
          await expect(panel()).toBeVisible();
          await load();
          await expect(panel()).toContainText(input.id);
          const d = await api('get', 'intelligence/sourcing-economics/contexts/' + ctx.id);
          expect(d.quotes[0].metadata_json).toEqual(input.metadata_json);
          expect(
            (
              await api(
                'get',
                'intelligence/sourcing-economics/calculations/' + oldCalc.calculation.id,
              )
            ).exact_amounts,
          ).toEqual(oldCalc.exact_amounts);
        });
        await check('D-PG-03-STALE-EXPLICIT-REPLACE-HISTORY', async () => {
          const price = width === 1440 ? '14.0001' : '15.0001';
          const revised = await post('intelligence/sourcing/quotes', {
            ...graph.quote_body,
            supplier_id: graph.supplier,
            quote_reference: 'SYNTHETIC revised ' + width,
            unit_price: price,
            commercial_terms: {
              ...graph.quote_body.commercial_terms,
              pricing: 'FLAT',
              price_tiers: [],
            },
            expected_previous_version: row.version,
            idempotency_key: runKey + '-rev-' + width,
          });
          await load();
          await expect(panel()).toContainText('STALE');
          const stale = await freezeCalculate();
          expect(stale.s.completeness).toBe('PARTIAL');
          expect(stale.detail.calculation.warnings).toContain('Calculation includes stale inputs.');
          expected.snapshots.push(stale.s);
          expected.calculations.push(stale.detail);
          const child = await compare(source.id);
          await review(child);
          await panel().locator('[name="economic-source-quote"]').selectOption(revised.id);
          await panel().locator('[name="economic-replace-input"]').selectOption(input.id);
          await key(panel().locator('[name="confirm-recorded-input"]'), 'Space');
          await key(
            panel().getByRole('button', { name: 'Record linked economic input', exact: true }),
          );
          await expect(panel().getByRole('status')).toContainText('Linked input saved');
          const d = await api('get', 'intelligence/sourcing-economics/contexts/' + ctx.id);
          expect(d.quotes).toHaveLength(1);
          expect(d.quote_history).toHaveLength(2);
          expect(d.quotes[0].metadata_json.recorded_quote_link_v1.supersedes_input_id).toBe(
            input.id,
          );
          expect(d.quote_history.find((x) => x.id === input.id).metadata_json).toEqual(
            input.metadata_json,
          );
          expected.inputs.push(d.quotes[0]);
          expected.comparisons.push(child);
          const fresh = await freezeCalculate();
          expect(fresh.detail.exact_amounts.total_included_cost).toBe(scaledTotal(price, 100));
          expect(
            fresh.detail.breakdown.find(
              (x) => x.category === 'PRODUCT_COST' && x.inclusion_status === 'INCLUDED',
            ).lineage.recorded_quote,
          ).toMatchObject({
            comparison_id: child.id,
            quote_id: revised.id,
            quote_version: revised.version,
            override: null,
          });
          expect(
            await api(
              'get',
              'intelligence/sourcing-economics/calculations/' + oldCalc.calculation.id,
            ),
          ).toEqual(oldCalc);
          expect(
            (await api('get', 'intelligence/sourcing-economics/snapshots/' + oldSnapshot.id))
              .snapshot.payload,
          ).toEqual(oldSnapshot.payload);
          expected.snapshots.push(fresh.s);
          expected.calculations.push(fresh.detail);
          source = child;
          row = child.payload.projection.recorded_price_comparison.rows.find(
            (r) => r.supplier_id === graph.supplier && r.current && r.eligible,
          );
        });
        await check('D-PG-04-ERRORS-AND-HUMAN-BOUNDARY', async () => {
          const d = await api('get', 'intelligence/sourcing-economics/contexts/' + ctx.id),
            body = {
              context_id: ctx.id,
              supplier_quote_id: row.quote_id,
              idempotency_key: runKey + '-negative-' + width,
              recorded_source: {
                comparison_id: source.id,
                quote_version: row.version,
                expected_context_version: d.context.version,
                confirmed: true,
                supersedes_input_id: d.quotes[0].id,
              },
            };
          await api(
            'post',
            'intelligence/sourcing-economics/quotes',
            { ...body, recorded_source: { ...body.recorded_source, confirmed: false } },
            422,
          );
          await api(
            'post',
            'intelligence/sourcing-economics/quotes',
            {
              ...body,
              recorded_source: {
                ...body.recorded_source,
                comparison_id: '00000000-0000-4000-8000-000000009999',
              },
            },
            404,
          );
          // An independent incompatible context must not mutate the positive history fixture.
          const changed = (
            await post('intelligence/sourcing-economics/contexts', {
              product_id: graph.product,
              supplier_id: graph.supplier,
              target_quantity: '100',
              quantity_unit: 'PIECE',
              base_currency: 'USD',
              idempotency_key: runKey + '-incompatible-' + width,
            })
          ).context;
          await api(
            'post',
            'intelligence/sourcing-economics/quotes',
            {
              ...body,
              context_id: changed.id,
              recorded_source: {
                ...body.recorded_source,
                expected_context_version: contextVersion(changed),
                supersedes_input_id: null,
              },
            },
            409,
          );
          await panel()
            .locator('[name="economic-comparison-id"]')
            .fill('00000000-0000-4000-8000-000000009999');
          await key(panel().getByRole('button', { name: 'Review recorded source', exact: true }));
          await expect(panel().getByRole('alert')).toContainText('no alternative');
          await expect(panel()).toContainText('not supplier selection');
          const forbidden = await p.request.post(
            origin + `/api/v1/intelligence/sourcing/rfqs/${graph.rfq}/approve`,
            { data: {} },
          );
          expect(forbidden.status()).toBe(403);
        });
        await check('D-PG-05-KEYBOARD-AXE', async () => {
          await load();
          await panel().locator('summary').first().focus();
          await p.keyboard.press('Enter');
          await p.addScriptTag({
            path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
          });
          const a = await p.evaluate(async () => {
            const r = await window.axe.run('app-recorded-quote-input', {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
            });
            return {
              violations: r.violations.map((v) => ({
                id: v.id,
                targets: v.nodes.map((n) => n.target),
              })),
              incomplete: r.incomplete.map((v) => ({
                id: v.id,
                targets: v.nodes.map((n) => n.target),
              })),
            };
          });
          report.axe.push({ width, ...a });
          expect(a.violations).toEqual([]);
          await p.screenshot({
            path: path.join(folder, `${width}-linked-history.png`),
            fullPage: true,
          });
        });
        if (width === 390)
          await check('D-PG-06-CONCURRENT-SOURCE-AND-RETRIES', async () => {
            const createRaceContext = async (key) =>
              (
                await post('intelligence/sourcing-economics/contexts', {
                  product_id: graph.product,
                  supplier_id: graph.supplier,
                  target_quantity: '100',
                  quantity_unit: 'PIECE',
                  base_currency: 'INR',
                  idempotency_key: runKey + key,
                })
              ).context;
            const raceCtx = await createRaceContext('-race');
            const current = await compare(source.id);
            const r = current.payload.projection.recorded_price_comparison.rows.find(
              (x) => x.supplier_id === graph.supplier && x.current && x.eligible,
            );
            const request = {
              context_id: raceCtx.id,
              supplier_quote_id: r.quote_id,
              idempotency_key: runKey + '-race-import',
              recorded_source: {
                comparison_id: current.id,
                quote_version: r.version,
                expected_context_version: 1,
                confirmed: true,
              },
            };
            const responses = await Promise.all([
              p.request.post(origin + '/api/v1/intelligence/sourcing/quotes', {
                data: {
                  ...graph.quote_body,
                  supplier_id: graph.supplier,
                  unit_price: '16.0001',
                  commercial_terms: {
                    ...graph.quote_body.commercial_terms,
                    pricing: 'FLAT',
                    price_tiers: [],
                  },
                  expected_previous_version: r.version,
                  idempotency_key: runKey + '-raced-source',
                },
              }),
              p.request.post(origin + '/api/v1/intelligence/sourcing-economics/quotes', {
                data: request,
              }),
            ]);
            expect(responses[0].status()).toBe(201);
            expect([201, 409]).toContain(responses[1].status());
            const raceRead = await api(
              'get',
              'intelligence/sourcing-economics/contexts/' + raceCtx.id,
            );
            if (responses[1].status() === 201) {
              expect(raceRead.quotes).toHaveLength(1);
              expect(raceRead.quotes[0].metadata_json.recorded_quote_link_v1.normalized).toEqual(
                r.normalized,
              );
              expect(raceRead.quotes[0].recorded_link_status.status).toBe('STALE');
              expected.inputs.push(raceRead.quotes[0]);
            } else expect(raceRead.quotes).toHaveLength(0);
            expected.races.push({
              source_status: responses[0].status(),
              import_status: responses[1].status(),
              context_id: raceCtx.id,
              import_ids: raceRead.quotes.map((x) => x.id),
            });
            const retryCtx = await createRaceContext('-retry');
            const latest = await compare(current.id);
            const chosen = latest.payload.projection.recorded_price_comparison.rows.find(
              (x) => x.supplier_id === graph.supplier && x.current && x.eligible,
            );
            const exact = {
              context_id: retryCtx.id,
              supplier_quote_id: chosen.quote_id,
              idempotency_key: runKey + '-same-key',
              recorded_source: {
                comparison_id: latest.id,
                quote_version: chosen.version,
                expected_context_version: 1,
                confirmed: true,
              },
            };
            const retry = await Promise.all([
              p.request.post(origin + '/api/v1/intelligence/sourcing-economics/quotes', {
                data: exact,
              }),
              p.request.post(origin + '/api/v1/intelligence/sourcing-economics/quotes', {
                data: exact,
              }),
            ]);
            expect(retry.map((x) => x.status())).toEqual([201, 201]);
            const bodies = await Promise.all(retry.map((x) => x.json()));
            expect(bodies[0].quote.id).toBe(bodies[1].quote.id);
            expect((await post('intelligence/sourcing-economics/quotes', exact)).quote.id).toBe(
              bodies[0].quote.id,
            );
            await api(
              'post',
              'intelligence/sourcing-economics/quotes',
              {
                ...exact,
                recorded_source: {
                  ...exact.recorded_source,
                  unit_price_override: '1',
                  override_reason: 'Conflicting payload',
                },
              },
              409,
            );
            expected.inputs.push(
              (await api('get', 'intelligence/sourcing-economics/contexts/' + retryCtx.id))
                .quotes[0],
            );
            expected.races.push({
              same_key_ids: bodies.map((x) => x.quote.id),
              context_id: retryCtx.id,
              conflicting_payload_status: 409,
            });
          });
      } finally {
        await context.close();
      }
    }
    expect(report.external).toEqual([]);
    expect(report.page_errors).toEqual([]);
    await fs.writeFile(
      path.join(folder, 'browser-expected-linkage.json'),
      JSON.stringify(expected, null, 2),
    );
  }
  report.status = 'PASS';
} catch (e) {
  report.status = 'FAIL';
  Object.assign(report, safeFailure(e));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) {
    const port = server.address().port;
    await new Promise((r) => server.close(r));
    report.cleanup.web_endpoint_absent = await absent(port);
  } else report.cleanup.web_endpoint_absent = true;
  report.cleanup.browser_closed = true;
  await persist();
  console.log(
    JSON.stringify({
      status: report.status,
      checks: report.checks.length,
      contexts: report.contexts.length,
      raw_output_persisted: false,
    }),
  );
}
