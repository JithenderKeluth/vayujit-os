// Real cookies and application responses only. No route fulfilment or auth overrides.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium, expect as baseExpect } from '@playwright/test';
import { validHandoffSession } from './persisted-handoff-profile.mjs';
const expect = baseExpect.configure({ timeout: 20000 });
const folder = path.resolve(process.argv[2]);
const s = JSON.parse(await fs.readFile(path.join(folder, 'session.json'), 'utf8'));
if (!validHandoffSession(s)) throw Error('ATTESTED_HANDOFF_SESSION_REQUIRED');
const origin = s.origin;
const w = await fetch(origin + '/__qa/witness').then((r) => r.json());
if (w.token !== s.token || !w.disposable) throw Error('WITNESS_REQUIRED');
const ids = await fs
  .readFile(path.join(folder, 'fixture-ids.json'), 'utf8')
  .then(JSON.parse)
  .catch(() => ({}));
const report = {
  status: 'RUNNING',
  token: s.token,
  checks: [],
  network: [],
  axe: [],
  external_requests: [],
  page_errors: [],
  authentication: 'REAL_APPLICATION_LOGIN',
  persistence: 'POSTGRESQL_PENDING_INDEPENDENT_READBACK',
  browser: '',
};
const credentials = {
  email: `qa-handoff-${s.token}@example.com`,
  password: 'SyntheticHandoffOnly!' + s.token,
};
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
});
report.browser = browser.version();
let current;
const save = () =>
  fs.writeFile(path.join(folder, 'fixture-ids.json'), JSON.stringify(ids, null, 2));
async function check(name, fn) {
  report.stage = name;
  await fs.writeFile(path.join(folder, 'browser-report.json'), JSON.stringify(report, null, 2));
  try {
    await fn();
    report.checks.push({ name, status: 'PASS' });
  } catch (e) {
    report.checks.push({ name, status: 'FAIL', exception_type: e.constructor.name });
    throw e;
  } finally {
    await fs.writeFile(path.join(folder, 'browser-report.json'), JSON.stringify(report, null, 2));
  }
}
function responseWait(page, predicate) {
  const waiting = page.waitForResponse(predicate);
  waiting.catch(() => {}); // Capture action failures in the report before an outstanding wait rejects.
  return waiting;
}
async function context(viewport) {
  const c = await browser.newContext({
    viewport,
    isMobile: viewport.width < 500,
    hasTouch: viewport.width < 500,
    serviceWorkers: 'block',
  });
  await c.route('**/*', (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : (report.external_requests.push({ method: route.request().method(), status: 'BLOCKED' }),
        route.abort()),
  );
  const p = await c.newPage();
  p.setDefaultTimeout(20000);
  p.on('dialog', (d) => d.accept());
  p.on('pageerror', (e) => report.page_errors.push({ type: e.name }));
  p.on('response', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/'))
      report.network.push({ path: u.pathname, method: r.request().method(), status: r.status() });
  });
  current = p;
  return { c, p };
}
async function api(p, method, suffix, data) {
  const r = await p.request[method](origin + '/api/v1/' + suffix, { data });
  report.network.push({
    path: '/api/v1/' + suffix.split('?')[0],
    method: method.toUpperCase(),
    status: r.status(),
  });
  if (!r.ok()) throw Error('CANONICAL_API_' + r.status());
  return r.status() === 204 ? null : r.json();
}
async function keyboard(p, locator) {
  await expect(locator).toBeEnabled();
  await locator.focus();
  await expect(locator).toBeFocused();
  await p.keyboard.press('Shift+Tab');
  await expect(locator).not.toBeFocused();
  await p.keyboard.press('Tab');
  await expect(locator).toBeFocused();
  await p.keyboard.press('Enter');
}
async function login(p, target) {
  await p.goto(origin + target);
  await expect(p).toHaveURL(/\/login/);
  await p.locator('#email').fill(credentials.email);
  await p.locator('#password').fill(credentials.password);
  await keyboard(p, p.getByRole('button', { name: 'Sign in', exact: true }));
  await expect(p).not.toHaveURL(/\/login/);
  expect((await api(p, 'get', 'auth/me')).email).toBe(credentials.email);
}
async function scan(p, locator, label, width) {
  await p.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
  const r = await locator.evaluate(async (el) => {
    const r = await window.axe.run(el, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return {
      violations: r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        targets: v.nodes.map((n) => n.target),
      })),
      incomplete: r.incomplete.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
    };
  });
  report.axe.push({ label, width, ...r });
  expect(r.violations).toEqual([]);
}
try {
  const desktop = await context({ width: 1440, height: 1000 }),
    p = desktop.p;
  await check(
    'one synthetic owner created through real setup; real login after logout',
    async () => {
      if (!ids.owner) {
        await p.goto(origin + '/setup');
        await p.locator('#full-name').fill('[QA SYNTHETIC] Persisted Handoff Owner');
        await p.locator('#email').fill(credentials.email);
        await p.locator('#password').fill(credentials.password);
        await p.locator('#confirmation').fill(credentials.password);
        await keyboard(p, p.getByRole('button', { name: 'Create owner', exact: true }));
        await expect(p).toHaveURL(/\/dashboard/);
        ids.owner = (await api(p, 'get', 'auth/me')).id;
        await save();
        await api(p, 'post', 'auth/logout', {});
      }
      await login(p, '/intelligence/product-opportunities');
    },
  );
  await check(
    'one canonical synthetic opportunity and explicit HUMAN selection; exact Catalog conversion',
    async () => {
      if (!ids.brand) {
        ids.brand = (await api(p, 'post', 'brands', { name: '[QA SYNTHETIC] Handoff Brand' })).id;
        await save();
      }
      if (!ids.opportunity) {
        const op = await api(p, 'post', 'intelligence/product-opportunities', {
          name: '[QA SYNTHETIC] Handoff Bottle',
          description:
            'Synthetic reusable bottle for isolated handoff QA. Not live product evidence.',
          product_concept: 'stainless steel insulated water bottles',
          category: 'Home & Kitchen',
          target_marketplace: 'AMAZON_IN',
          target_region: 'IN',
          origin: 'manual',
          notes: 'DETERMINISTIC_TEST / SYNTHETIC',
          idempotency_key: s.token + '-op',
        });
        ids.opportunity = op.id;
        ids.name = op.name;
        await save();
        const constraint = await api(
          p,
          'post',
          `intelligence/product-opportunities/${op.id}/constraints`,
          {
            available_capital: '300000',
            currency: 'INR',
            marketplace: 'AMAZON_IN',
            idempotency_key: s.token + '-constraint',
          },
        );
        const a = await api(p, 'post', `intelligence/product-opportunities/${op.id}/assessments`, {
          constraint_version_id: constraint.id,
          evidence_state: 'insufficient_evidence',
          status: 'created',
          input_snapshot: { evidence_environment: 'DETERMINISTIC_TEST' },
        });
        ids.assessment = a.id;
        await save();
        await api(
          p,
          'post',
          `intelligence/product-opportunities/${op.id}/assessments/${a.id}/score`,
          { idempotency_key: s.token + '-score' },
        );
      }
      await p.goto(origin + `/intelligence/product-opportunities/${ids.opportunity}`);
      const actions = p.locator('app-opportunity-next-actions');
      if (!ids.product) {
        await keyboard(
          p,
          actions.getByRole('button', { name: 'Select for further investigation', exact: true }),
        );
        await expect(
          actions.getByText('Selected for further investigation.', { exact: true }),
        ).toBeVisible();
        await keyboard(
          p,
          actions.getByText('Prepare this selected product in Catalog', { exact: true }),
        );
        await actions.locator('[name=catalogBrand]').selectOption(ids.brand);
        await actions.locator('[name=confirmCatalog]').check();
        const wait = responseWait(
          p,
          (r) =>
            r.request().method() === 'POST' &&
            r.url().endsWith(`/catalog/opportunities/${ids.opportunity}/convert`),
        );
        await keyboard(
          p,
          actions.getByRole('button', { name: 'Create or open Catalog draft', exact: true }),
        );
        const response = await wait;
        expect(response.status()).toBe(201);
        const converted = await response.json();
        ids.product = converted.product.id;
        await save();
      }
    },
  );
  await check(
    'synthetic supplier fixture persists with DISABLED providers and no external calls',
    async () => {
      if (!ids.supplier) {
        const r = await api(p, 'post', 'intelligence/suppliers/research', {
          product_opportunity_id: ids.opportunity,
          mode: 'LOCAL_FIXTURE',
          max_candidates: 1,
          idempotency_key: s.token + '-supplier',
        });
        expect(r.result.external_calls).toBe(false);
      }
      const projection = await api(
        p,
        'get',
        `intelligence/suppliers/research-results?opportunity_id=${ids.opportunity}`,
      );
      expect(projection.execution_mode).toBe('DISABLED');
      expect(projection.suppliers).toHaveLength(1);
      const supplier = projection.suppliers[0];
      ids.supplier = supplier.id;
      ids.supplier_name = supplier.display_name;
      await save();
      expect(supplier.freshness.sources.length).toBeGreaterThan(0);
      expect(supplier.freshness.sources.every((x) => x.synthetic === true)).toBe(true);
    },
  );
  for (const width of [1440, 390]) {
    let run = desktop;
    if (width === 390) {
      run = await context({ width: 390, height: 844 });
      await login(run.p, `/intelligence/product-opportunities/${ids.opportunity}`);
    }
    const p = run.p;
    await check(`${width}: evidence card to exact Supplier by keyboard and reload`, async () => {
      await p.goto(origin + `/intelligence/product-opportunities/${ids.opportunity}`);
      const link = p.getByRole('link', { name: 'View Suppliers', exact: true });
      expect(
        new URL(await link.getAttribute('href'), origin).searchParams.get('opportunity_id'),
      ).toBe(ids.opportunity);
      await keyboard(p, link);
      await expect(
        p.getByRole('heading', { name: 'Suppliers for ' + ids.name, exact: true }),
      ).toBeVisible();
      await expect(
        p.getByRole('button', { name: 'Find suppliers for this product', exact: true }),
      ).toBeDisabled();
      await keyboard(p, p.getByRole('button', { name: 'View supplier', exact: true }));
      await expect(p.locator('#supplier-detail')).toBeFocused();
      await p.reload();
      expect(new URL(p.url()).searchParams.get('supplier_id')).toBe(ids.supplier);
      await expect(p.locator('#supplier-detail')).toContainText(ids.supplier_name);
      await p.screenshot({ path: path.join(folder, `${width}-supplier.png`), fullPage: true });
    });
    await check(`${width}: Supplier to saved Economics exact graph and UNKNOWN costs`, async () => {
      await keyboard(
        p,
        p.getByRole('link', { name: 'Continue to sourcing economics', exact: true }),
      );
      await expect(p).toHaveURL(/\/intelligence\/sourcing-economics\?/);
      await expect(
        p.getByRole('heading', { name: 'Product and supplier for this evaluation', exact: true }),
      ).toBeVisible();
      expect(new URL(p.url()).searchParams.get('opportunity_id')).toBe(ids.opportunity);
      expect(new URL(p.url()).searchParams.get('supplier_id')).toBe(ids.supplier);
      if (!ids.context) {
        await p.getByLabel('Base currency', { exact: true }).fill('INR');
        await p.keyboard.press('Tab');
        await expect(p.getByLabel('Target quantity', { exact: true })).toBeFocused();
        await p.getByLabel('Target quantity', { exact: true }).fill('12');
        await p.getByLabel('Quantity unit', { exact: true }).fill('unit');
        const wait = responseWait(
          p,
          (r) =>
            r.request().method() === 'POST' && r.url().endsWith('/sourcing-economics/contexts'),
        );
        await keyboard(p, p.getByRole('button', { name: 'Create context', exact: true }));
        const r = await wait;
        expect(r.status()).toBe(201);
        const data = await r.json();
        ids.context = data.context.id;
        await save();
      } else {
        const u = new URL(p.url());
        u.searchParams.set('economic_context_id', ids.context);
        await p.goto(u.href);
      }
      await p.reload();
      await expect(p.getByRole('button', { name: 'Create context', exact: true })).toBeDisabled();
      const data = await api(p, 'get', `intelligence/sourcing-economics/contexts/${ids.context}`);
      const c = data.context;
      expect(c.product_id).toBe(ids.product);
      expect(c.product_opportunity_id).toBe(ids.opportunity);
      expect(c.canonical_supplier_id).toBe(ids.supplier);
      expect(c.base_currency).toBe('INR');
      await expect(p.locator('body')).toContainText('UNKNOWN');
      await p.screenshot({ path: path.join(folder, `${width}-economics.png`), fullPage: true });
    });
    await check(`${width}: Open in Catalog uses exact Product after reload`, async () => {
      const link = p.getByRole('link', { name: 'Open in Catalog', exact: true });
      await expect(link).toHaveAttribute('href', `/catalog/${ids.product}`);
      await keyboard(p, link);
      await expect(p).toHaveURL(origin + `/catalog/${ids.product}`);
      await p.reload();
      expect(new URL(p.url()).pathname).toBe(`/catalog/${ids.product}`);
      await expect(p.getByRole('heading', { name: ids.name, exact: true })).toBeVisible();
      if (!ids.draft) {
        const wait = responseWait(
          p,
          (r) =>
            r.request().method() === 'POST' &&
            r.url().endsWith(`/catalog/products/${ids.product}/listing-drafts`),
        );
        await keyboard(p, p.getByRole('button', { name: 'Start Amazon India draft', exact: true }));
        const r = await wait;
        expect(r.status()).toBe(201);
        const draft = await r.json();
        ids.draft = draft.id;
        ids.draft_version = draft.version;
        await save();
      }
    });
    await check(
      `${width}: selected Flipkart card preserves destination and focus on reload`,
      async () => {
        await keyboard(p, p.getByRole('link', { name: 'Marketplace readiness', exact: true }));
        const row = p
          .getByRole('row')
          .filter({ has: p.getByRole('rowheader', { name: 'flipkart', exact: true }) });
        await keyboard(
          p,
          row.getByRole('link', { name: 'Prepare local draft for flipkart', exact: true }),
        );
        await expect(p).toHaveURL(origin + `/catalog/${ids.product}#catalog-draft-flipkart`);
        await expect(p.locator('#catalog-draft-flipkart')).toBeFocused();
        await p.keyboard.press('Tab');
        await expect(
          p.getByRole('button', { name: 'Start Flipkart draft', exact: true }),
        ).toBeFocused();
        await p.reload();
        await expect(p.locator('#catalog-draft-flipkart')).toBeFocused();
        await scan(p, p.locator('#catalog-draft-flipkart'), 'Flipkart destination', width);
      },
    );
    await check(
      `${width}: Amazon missing prerequisite editor; versioned currency save and focus`,
      async () => {
        await keyboard(p, p.getByRole('link', { name: 'Marketplace readiness', exact: true }));
        const row = p
          .getByRole('row')
          .filter({ has: p.getByRole('rowheader', { name: 'amazon', exact: true }) });
        await expect(row).toContainText('Not connected');
        await expect(row).toContainText('No persisted marketplace listing');
        await keyboard(
          p,
          row.getByRole('link', { name: 'Prepare local draft for amazon', exact: true }),
        );
        const card = p.locator('#catalog-draft-amazon_in');
        await expect(card).toBeFocused();
        await expect(card).toContainText('Selected destination: Amazon India');
        await expect(
          card.getByRole('button', { name: 'Approve as HUMAN', exact: true }),
        ).toHaveCount(0);
        await p.keyboard.press('Tab');
        await expect(card.getByLabel('Title', { exact: true })).toBeFocused();
        for (const label of [
          'Description',
          'Category',
          'Image reference (private product preview)',
          'Intended price (estimate, not profit)',
          'Currency (for example INR)',
        ]) {
          await p.keyboard.press('Tab');
          await expect(card.getByLabel(label, { exact: true })).toBeFocused();
        }
        await p.keyboard.press('ControlOrMeta+A');
        await p.keyboard.type('INR');
        await p.keyboard.press('Tab');
        await expect(card.getByLabel('Compliance JSON', { exact: true })).toBeFocused();
        await p.keyboard.press('Tab');
        await expect(card.getByRole('button', { name: 'Save draft', exact: true })).toBeFocused();
        const wait = responseWait(
          p,
          (r) =>
            r.request().method() === 'PATCH' &&
            r.url().endsWith(`/catalog/listing-drafts/${ids.draft}`),
        );
        await p.keyboard.press('Enter');
        const response = await wait;
        expect(response.status()).toBe(200);
        const request = response.request().postDataJSON(),
          draft = await response.json();
        expect(request.version).toBe(ids.draft_version);
        expect(draft.version).toBe(ids.draft_version + 1);
        ids.draft_version = draft.version;
        await save();
        expect(draft.product_id).toBe(ids.product);
        expect(draft.channel).toBe('amazon_in');
        expect(draft.intended_price_amount).toBeNull();
        expect(draft.intended_currency).toBe('INR');
        expect(draft.human_review_state).toBe('not_reviewed');
        await p.reload();
        await expect(card).toBeFocused();
        await expect(card.getByLabel('Currency (for example INR)', { exact: true })).toHaveValue(
          'INR',
        );
        await scan(p, card, 'Amazon saved local draft', width);
        await card.screenshot({ path: path.join(folder, `${width}-saved-draft.png`) });
        expect(
          await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        ).toBe(true);
      },
    );
    await check(
      `${width}: persisted local readiness, HUMAN review, disconnected provider and publication are distinct`,
      async () => {
        await keyboard(p, p.getByRole('link', { name: 'Marketplace readiness', exact: true }));
        await expect(p).toHaveURL(origin + `/products/${ids.product}/channels`);
        await p.reload();
        const row = p
          .getByRole('row')
          .filter({ has: p.getByRole('rowheader', { name: 'amazon', exact: true }) });
        for (const text of [
          'incomplete',
          'HUMAN review: not_reviewed',
          'Not connected',
          'No persisted marketplace listing',
          'intended_price',
        ])
          await expect(row).toContainText(text);
        await expect(p.locator('body')).toContainText(
          'live account authorization and execution permission are separate',
        );
        await p.screenshot({
          path: path.join(folder, `${width}-separate-gates.png`),
          fullPage: true,
        });
      },
    );
    await check(
      `${width}: logout invalidates session; fresh context real login reconstructs exact draft`,
      async () => {
        await api(p, 'post', 'auth/logout', {});
        expect((await p.request.get(origin + '/api/v1/auth/me')).status()).toBe(401);
        await run.c.close();
        const fresh = await context({ width, height: width === 390 ? 844 : 1000 });
        await login(fresh.p, `/catalog/${ids.product}#catalog-draft-amazon_in`);
        await expect(fresh.p).toHaveURL(origin + `/catalog/${ids.product}#catalog-draft-amazon_in`);
        const card = fresh.p.locator('#catalog-draft-amazon_in');
        await expect(card).toBeFocused();
        await expect(card.getByLabel('Currency (for example INR)', { exact: true })).toHaveValue(
          'INR',
        );
        await expect(fresh.p.getByRole('heading', { name: ids.name, exact: true })).toBeVisible();
        await fresh.p.reload();
        await expect(card).toBeFocused();
        report.reconstruction ??= [];
        report.reconstruction.push({
          width,
          url_context: { product_id: ids.product, destination_fragment: 'amazon_in' },
          persisted: {
            draft_id: ids.draft,
            channel: 'amazon_in',
            intended_currency: 'INR',
            version: ids.draft_version,
          },
          authentication: 'fresh login / new context / no storageState',
        });
        await card.screenshot({ path: path.join(folder, `${width}-fresh-login.png`) });
        await api(fresh.p, 'post', 'auth/logout', {});
        await fresh.c.close();
      },
    );
  }
  report.status = 'PASS_BROWSER_PENDING_DATABASE_READBACK';
} catch (e) {
  report.status = 'FAIL';
  report.safe_error = e.message.startsWith('CANONICAL_API_')
    ? e.message
    : 'ASSERTION_OR_FIXTURE_FAILED';
  report.failure_location = e.stack
    ?.split('\n')
    .filter((l) => l.includes('persisted-handoff-browser.mjs'))
    .map((l) => l.trim().replaceAll(process.cwd(), '<repo>'));
  if (current && !current.isClosed())
    await current
      .screenshot({ path: path.join(folder, 'failure.png'), fullPage: true })
      .catch(() => {});
} finally {
  await browser.close();
  report.browser_closed = true;
  report.passed = report.checks.filter((x) => x.status === 'PASS').length;
  report.failed = report.checks.filter((x) => x.status === 'FAIL').length;
  await fs.writeFile(path.join(folder, 'browser-report.json'), JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      status: report.status,
      stage: report.stage,
      passed: report.passed,
      failed: report.failed,
    }),
  );
  if (report.failed) process.exitCode = 1;
}
