// Real Angular production bundle, owned loopback-only server, one in-memory API fixture.
// No proxy, database, provider or existing browser/process is used.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { chromium, expect } from '@playwright/test';
import { makeFixture } from './seller-handoff-offline-fixture.mjs';
import { exerciseMarketplaceDraft } from './marketplace-draft-handoff.mjs';
import { exerciseTextareaContrast } from './catalog-textarea-contrast.mjs';
const mode = process.argv[2];
if (
  ![
    'before',
    'after',
    'catalog-before',
    'catalog-after',
    'marketplace-before',
    'marketplace-after',
    'integrated-replay',
    'textarea-contrast',
  ].includes(mode)
)
  throw Error('Unknown offline handoff test mode');
const marketplaceHandoff = mode.startsWith('marketplace-') || mode === 'integrated-replay';
const catalogHandoff = mode === 'catalog-after' || marketplaceHandoff;
const root = path.resolve(
  `tmp/qa-handoff-offline/${mode === 'catalog-before' ? 'after' : mode === 'marketplace-before' ? 'catalog-after' : mode}/browser`,
);
await fs.access(path.join(root, 'index.html'));
const output = path.resolve(`tmp/qa-handoff-offline/evidence-${mode}-${Date.now()}`);
await fs.mkdir(output, { recursive: true });
const report = {
  mode,
  artifact_directory: path.relative(process.cwd(), output),
  scope: 'OFFLINE FRONTEND API-CONTRACT FIXTURE; NOT CANONICAL DATABASE CERTIFICATION',
  fixture: 'single-selected-opportunity-with-no-active-journey',
  fixture_definition_sha256: crypto
    .createHash('sha256')
    .update(await fs.readFile('qa/seller-handoff-offline-fixture.mjs'))
    .digest('hex'),
  build_index_sha256: crypto
    .createHash('sha256')
    .update(await fs.readFile(path.join(root, 'index.html')))
    .digest('hex'),
  checks: [],
  accessibility_scans: [],
  external_requests_blocked: [],
  viewports: [],
};
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--disable-background-networking', '--disable-component-update', '--disable-sync'],
});
try {
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 390, height: 844 },
  ]) {
    const fixture = makeFixture();
    const identityReads = [];
    const identityPaths = {
      [`/api/v1/intelligence/product-opportunities/${fixture.ids.op}`]: 'opportunity',
      '/api/v1/intelligence/suppliers/research-results': 'supplier_projection',
      [`/api/v1/intelligence/sourcing-economics/contexts/${fixture.ids.context}`]:
        'saved_economics',
      [`/api/v1/catalog/products/${fixture.ids.product}`]: 'catalog',
    };
    const server = http.createServer(async (req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        if (url.pathname.startsWith('/api/v1/')) {
          const chunks = [];
          for await (const data of req) chunks.push(data);
          const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
          const result = fixture.handle(req.method, url, body);
          const stage = identityPaths[url.pathname];
          if (
            mode === 'integrated-replay' &&
            req.method === 'GET' &&
            result.status === 200 &&
            stage
          ) {
            const data = result.body;
            const row = data.product_context || data.context || data;
            identityReads.push({
              stage,
              scenario: fixture.state.catalogState,
              path: url.pathname,
              opportunity_id:
                stage === 'opportunity'
                  ? data.id
                  : row.opportunity_id ||
                    row.product_opportunity_id ||
                    data.lineage?.opportunity_id,
              product_id: data.product?.id || row.product_id,
            });
          }
          res.writeHead(result.status, {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...result.headers,
          });
          res.end(JSON.stringify(result.body));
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
          .catch(() => null);
        const target = real ?? path.join(root, 'index.html');
        const mime = {
          '.html': 'text/html',
          '.js': 'text/javascript',
          '.css': 'text/css',
          '.svg': 'image/svg+xml',
          '.png': 'image/png',
          '.ico': 'image/x-icon',
          '.woff2': 'font/woff2',
        };
        res.writeHead(200, {
          'Content-Type': mime[path.extname(target)] ?? 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        res.end(await fs.readFile(target));
      } catch {
        res.writeHead(500).end();
      }
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const context = await browser.newContext({
      viewport,
      serviceWorkers: 'block',
      isMobile: viewport.width < 500,
      hasTouch: viewport.width < 500,
    });
    await context.route('**/*', (route) => {
      if (new URL(route.request().url()).origin !== origin) {
        report.external_requests_blocked.push('NON_FIXTURE_ORIGIN');
        return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.__offlineFocus = [];
      document.addEventListener('focusin', (event) => {
        window.__offlineFocus.push({ tag: event.target.tagName, id: event.target.id });
        window.__offlineFocus = window.__offlineFocus.slice(-32);
      });
    });
    page.setDefaultTimeout(10000);
    const errors = [],
      consoleErrors = [],
      networkErrors = [];
    const expectedDenials = [];
    let handoffHref = '';
    const transitions = [];
    page.on('framenavigated', (frame) => {
      if (frame !== page.mainFrame() || !frame.url().startsWith(origin)) return;
      const url = new URL(frame.url());
      transitions.push(url.pathname + url.search + url.hash);
    });
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !message.text().startsWith('Failed to load resource:'))
        consoleErrors.push(message.text());
    });
    page.on('response', (response) => {
      const p = new URL(response.url()).pathname;
      if (response.status() >= 400 && !(response.status() === 401 && p === '/api/v1/auth/me'))
        networkErrors.push({ path: p, status: response.status() });
    });
    async function check(name, action) {
      await action();
      report.checks.push({ viewport: viewport.width, name, status: 'PASS' });
    }
    try {
      const opportunityPath =
        mode === 'textarea-contrast'
          ? `/catalog/${fixture.ids.product}#catalog-draft-amazon_in`
          : `/intelligence/product-opportunities/${fixture.ids.op}`;
      await page.goto(origin + opportunityPath);
      await page.getByLabel('Email', { exact: true }).fill('offline@example.test');
      await page.getByLabel('Password', { exact: true }).fill('OfflineFixtureOnly!');
      await page.getByRole('button', { name: 'Sign in', exact: true }).focus();
      await page.keyboard.press('Enter');
      if (mode === 'textarea-contrast') {
        await exerciseTextareaContrast({
          page,
          fixture,
          report,
          check,
          output,
          width: viewport.width,
        });
        expect(fixture.state.unexpected).toEqual([]);
        expect(errors).toEqual([]);
        expect(consoleErrors).toEqual([]);
        expect(networkErrors).toEqual([]);
        continue;
      }
      await expect(page.getByRole('link', { name: 'View Suppliers', exact: true })).toBeVisible();
      await check('opportunity workspace stays within the viewport', async () => {
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
        ).toBe(true);
      });
      const source = page.getByRole('link', { name: 'View Suppliers', exact: true });
      if (mode !== 'before') {
        await page.addScriptTag({
          path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
        });
        const scan = await source.evaluate(async (element) => {
          const result = await window.axe.run(element.closest('article'), {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
          });
          return {
            violations: result.violations.map((v) => ({
              id: v.id,
              impact: v.impact,
              targets: v.nodes.map((n) => n.target),
            })),
            incomplete: result.incomplete.map((v) => ({
              id: v.id,
              targets: v.nodes.map((n) => n.target),
            })),
          };
        });
        report.accessibility_scans.push({
          viewport: viewport.width,
          scope: 'Changed Suppliers / sourcing evidence card only',
          ...scan,
        });
        await check('changed evidence-card axe scan has no violations', async () =>
          expect(scan.violations).toEqual([]),
        );
      }
      const href = await source.getAttribute('href');
      handoffHref = href;
      await page.screenshot({
        path: path.join(output, `${viewport.width}-opportunity.png`),
        fullPage: true,
      });
      await check('existing primary handoff carries explicit product identity', async () => {
        const good = await page
          .getByRole('link', { name: 'Continue toward suppliers', exact: true })
          .getAttribute('href');
        expect(new URL(good, origin).searchParams.get('opportunity_id')).toBe(fixture.ids.op);
      });
      await source.focus();
      await page.keyboard.press('Shift+Tab');
      await expect(source).not.toBeFocused();
      await page.keyboard.press('Tab');
      await expect(source).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/intelligence\/cross-marketplace/);
      if (mode === 'before') {
        await check(
          'first break: detail evidence-card link omits opportunity context',
          async () => {
            expect(new URL(href, origin).searchParams.has('opportunity_id')).toBe(false);
            await expect(
              page.getByRole('heading', {
                name: 'Suppliers for ' + fixture.product.name,
                exact: true,
              }),
            ).toHaveCount(0);
            expect(
              fixture.state.requests.some(
                (r) => r.path === '/intelligence/suppliers/research-results',
              ),
            ).toBe(false);
          },
        );
      } else {
        await check('keyboard evidence-card handoff retains the exact opportunity', async () => {
          expect(new URL(page.url()).searchParams.get('opportunity_id')).toBe(fixture.ids.op);
          await expect(
            page.getByRole('heading', {
              name: 'Suppliers for ' + fixture.product.name,
              exact: true,
            }),
          ).toBeVisible();
        });
        await page.reload();
        await check(
          'supplier context and evidence survive reload without active-journey fallback',
          async () => {
            await expect(
              page.getByRole('heading', {
                name: 'Suppliers for ' + fixture.product.name,
                exact: true,
              }),
            ).toBeVisible();
            expect(
              fixture.state.requests.some(
                (r) =>
                  r.path === '/intelligence/suppliers/research-results' &&
                  r.query.includes(fixture.ids.op),
              ),
            ).toBe(true);
          },
        );
        await check('supplier workspace stays within the viewport', async () => {
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
          ).toBe(true);
        });
        await expect(
          page.getByRole('button', { name: 'Find suppliers for this product', exact: true }),
        ).toBeDisabled();
        const supplierButton = page.getByRole('button', { name: 'View supplier', exact: true });
        await supplierButton.focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#supplier-detail')).toBeFocused();
        await check(
          'supplier identity and synthetic evidence survive selection and reload',
          async () => {
            expect(new URL(page.url()).searchParams.get('supplier_id')).toBe(fixture.ids.supplier);
            await page.reload();
            await expect(page.locator('#supplier-detail')).toContainText(fixture.product.name);
            await expect(page.locator('#supplier-detail')).toContainText(
              '[QA SYNTHETIC] Offline supplier',
            );
            const advanced = page
              .locator('#supplier-detail')
              .getByText('Advanced technical details', { exact: true });
            await advanced.focus();
            await page.keyboard.press('Enter');
            const metadata = page
              .locator('#supplier-detail')
              .getByText('View source metadata', { exact: true });
            await metadata.focus();
            await page.keyboard.press('Enter');
            await expect(
              page.locator('#supplier-detail pre').filter({ hasText: 'fixture:handoff' }),
            ).toBeVisible();
            await expect(
              page.locator('#supplier-detail pre').filter({ hasText: 'fixture:handoff' }),
            ).toContainText('"synthetic": true');
          },
        );
        await page.screenshot({
          path: path.join(output, `${viewport.width}-selected-supplier.png`),
          fullPage: true,
        });
        const economicsLink = page.getByRole('link', {
          name: 'Continue to sourcing economics',
          exact: true,
        });
        await economicsLink.focus();
        await page.keyboard.press('Enter');
        await check(
          'supplier to economics carries canonical identities and unknown inputs',
          async () => {
            await expect(
              page.getByRole('heading', {
                name: 'Product and supplier for this evaluation',
                exact: true,
              }),
            ).toBeVisible();
            expect(new URL(page.url()).searchParams.get('opportunity_id')).toBe(fixture.ids.op);
            expect(new URL(page.url()).searchParams.get('supplier_id')).toBe(fixture.ids.supplier);
            await expect(page.locator('body')).toContainText(fixture.product.name);
            await expect(page.locator('body')).toContainText('UNKNOWN');
            expect(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= window.innerWidth + 1,
              ),
            ).toBe(true);
          },
        );
        await page.getByLabel('Base currency', { exact: true }).fill('INR');
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Target quantity', { exact: true })).toBeFocused();
        await page.getByLabel('Target quantity', { exact: true }).fill('12');
        await page.getByLabel('Quantity unit', { exact: true }).fill('unit');
        await page.getByRole('button', { name: 'Create context', exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/economic_context_id=/);
        await check(
          'explicit economic context save and reload retain the exact basis',
          async () => {
            await page.reload();
            await expect(
              page.getByRole('button', { name: 'Create context', exact: true }),
            ).toBeDisabled();
            expect(fixture.state.context.product_opportunity_id).toBe(fixture.ids.op);
            expect(fixture.state.context.product_id).toBe(fixture.ids.product);
            expect(fixture.state.context.canonical_supplier_id).toBe(fixture.ids.supplier);
            expect(fixture.state.context.base_currency).toBe('INR');
            expect(fixture.state.context.target_quantity).toBe(12);
            expect(
              fixture.state.writes.filter((w) => w.operation === 'save_fixture_economic_context'),
            ).toHaveLength(1);
          },
        );
        await page.screenshot({
          path: path.join(output, `${viewport.width}-saved-economics.png`),
          fullPage: true,
        });
        if (mode === 'catalog-before') {
          await check(
            'reproduction: saved economics has a linked Product but no Catalog action',
            async () => {
              expect(fixture.state.context.product_id).toBe(fixture.ids.product);
              await expect(
                page.getByRole('link', { name: 'Open in Catalog', exact: true }),
              ).toHaveCount(0);
              await expect(page.locator(`a[href="/catalog/${fixture.ids.product}"]`)).toHaveCount(
                0,
              );
            },
          );
          await page.screenshot({
            path: path.join(output, `${viewport.width}-missing-catalog-action.png`),
            fullPage: true,
          });
        }
        const economicsUrl = page.url();
        if (catalogHandoff) {
          await check(
            'keyboard Economics to Catalog action uses the exact linked Product',
            async () => {
              const open = page.getByRole('link', { name: 'Open in Catalog', exact: true });
              await expect(open).toHaveAttribute('href', `/catalog/${fixture.ids.product}`);
              await expect(page.locator('body')).toContainText(
                'not provider authorization or permission to publish',
              );
              await page.addScriptTag({
                path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
              });
              const scan = await open.evaluate(async (element) => {
                const result = await window.axe.run(element.closest('section'), {
                  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
                });
                return {
                  violations: result.violations.map((v) => ({
                    id: v.id,
                    impact: v.impact,
                    targets: v.nodes.map((n) => n.target),
                  })),
                  incomplete: result.incomplete.map((v) => ({
                    id: v.id,
                    targets: v.nodes.map((n) => n.target),
                  })),
                };
              });
              report.accessibility_scans.push({
                viewport: viewport.width,
                scope: 'Economics product/supplier scope panel',
                ...scan,
              });
              expect(scan.violations).toEqual([]);
              expect(scan.incomplete).toEqual([]);
              await open.focus();
              await page.keyboard.press('Shift+Tab');
              await expect(open).not.toBeFocused();
              await page.keyboard.press('Tab');
              await expect(open).toBeFocused();
              await page.screenshot({
                path: path.join(output, `${viewport.width}-catalog-link-focused.png`),
                fullPage: true,
              });
              await page.locator('section[aria-labelledby="scope-title"]').screenshot({
                path: path.join(output, `${viewport.width}-catalog-link-panel.png`),
              });
              await page.keyboard.press('Enter');
              await expect(page).toHaveURL(origin + `/catalog/${fixture.ids.product}`);
            },
          );
        } else {
          // Historical modes retain their explicit manual reopen as recorded evidence.
          await page.goto(origin + `/catalog/${fixture.ids.product}`);
        }
        await expect(
          page.getByRole('heading', { name: fixture.product.name, exact: true }),
        ).toBeVisible();
        if (catalogHandoff) {
          await check(
            'Catalog reload resolves the same linked Product before any draft save',
            async () => {
              await page.reload();
              await expect(page).toHaveURL(origin + `/catalog/${fixture.ids.product}`);
              await expect(
                page.getByRole('heading', { name: fixture.product.name, exact: true }),
              ).toBeVisible();
              const reads = fixture.state.requests.filter(
                (r) => r.path.startsWith('/catalog/products/') && r.method === 'GET',
              );
              expect(reads.length).toBeGreaterThan(0);
              expect(
                reads.every((r) => r.path.startsWith(`/catalog/products/${fixture.ids.product}`)),
              ).toBe(true);
            },
          );
        }
        await page.getByRole('button', { name: 'Start Amazon India draft', exact: true }).focus();
        await page.keyboard.press('Enter');
        await check(
          'Catalog local draft save and reload do not manufacture commercial readiness',
          async () => {
            await expect(
              page.getByRole('button', { name: 'Start Amazon India draft', exact: true }),
            ).toHaveCount(0);
            await page.reload();
            await expect(
              page.getByRole('heading', { name: fixture.product.name, exact: true }),
            ).toBeVisible();
            await expect(page.locator('body')).toContainText('not seller account connection');
            await expect(
              page.getByRole('button', { name: 'Approve as HUMAN', exact: true }),
            ).toHaveCount(0);
            expect(fixture.state.draft.product_id).toBe(fixture.ids.product);
            expect(fixture.state.draft.human_review_state).toBe('not_reviewed');
            expect(fixture.state.draft.readiness_state).toBe('BLOCKED');
            expect(fixture.state.draft.intended_price_amount).toBe(null);
            expect(
              fixture.state.writes.filter(
                (w) => w.operation === 'save_fixture_local_listing_draft',
              ),
            ).toHaveLength(1);
          },
        );
        await page.screenshot({
          path: path.join(output, `${viewport.width}-saved-local-draft.png`),
          fullPage: true,
        });
        await check('tested workspace fits the viewport without document overflow', async () => {
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth <= window.innerWidth + 1,
            ),
          ).toBe(true);
        });
        await check('no approval acquisition or publishing mutation was attempted', async () => {
          expect(
            fixture.state.requests
              .filter((r) => r.method !== 'GET' && r.path !== '/auth/login')
              .map((r) => r.path),
          ).toEqual([
            '/intelligence/sourcing-economics/contexts',
            `/catalog/products/${fixture.ids.product}/listing-drafts`,
          ]);
        });
        if (marketplaceHandoff) {
          await page.getByRole('link', { name: 'Marketplace readiness', exact: true }).focus();
          await page.keyboard.press('Enter');
          await expect(page).toHaveURL(origin + `/products/${fixture.ids.product}/channels`);
          await expect(
            page.getByRole('heading', {
              name: fixture.product.name + ' — marketplace preparation',
              exact: true,
            }),
          ).toBeVisible();
          await page.reload();
          await expect(
            page.getByRole('heading', {
              name: fixture.product.name + ' — marketplace preparation',
              exact: true,
            }),
          ).toBeVisible();
          const row = page
            .getByRole('row')
            .filter({ has: page.getByRole('rowheader', { name: 'flipkart', exact: true }) });
          const prepare = row.getByRole('link', { name: /Prepare local draft/ });
          await check(
            'marketplace preparation retains exact Product and disconnected destination after reload',
            async () => {
              await expect(row).toContainText('Not connected');
              await expect(row).toContainText('Not prepared');
              await expect(page.locator('body')).toContainText('Local preparation only');
              await expect(page.locator('body')).toContainText('profit are UNKNOWN');
            },
          );
          await prepare.focus();
          await page.keyboard.press('Enter');
          if (mode === 'marketplace-before') {
            await check(
              'reproduction: selected Flipkart destination is absent from Catalog handoff',
              async () => {
                await expect(page).toHaveURL(
                  origin + `/catalog/${fixture.ids.product}#drafts-title`,
                );
                await expect(
                  page.getByRole('heading', { name: fixture.product.name, exact: true }),
                ).toBeVisible();
                expect(new URL(page.url()).hash).not.toContain('flipkart');
                await expect(page.locator('#catalog-draft-flipkart')).toHaveCount(0);
              },
            );
            await page.screenshot({
              path: path.join(output, `${viewport.width}-destination-lost.png`),
              fullPage: true,
            });
            await page.addScriptTag({
              path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
            });
            const baselineScan = await page
              .locator('.channel-card')
              .filter({ has: page.getByRole('heading', { name: 'Amazon India', exact: true }) })
              .evaluate(async (element) => {
                const data = await window.axe.run(element, {
                  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
                });
                return {
                  violations: data.violations.map((v) => ({
                    id: v.id,
                    impact: v.impact,
                    targets: v.nodes.map((n) => n.target),
                  })),
                  incomplete: data.incomplete.map((v) => ({
                    id: v.id,
                    targets: v.nodes.map((n) => n.target),
                    messages: v.nodes.map((n) => n.failureSummary),
                  })),
                };
              });
            report.accessibility_scans.push({
              viewport: viewport.width,
              scope: 'Baseline existing Amazon draft card',
              ...baselineScan,
            });
            expect(baselineScan.violations).toEqual([]);
            for (const finding of baselineScan.incomplete) {
              (report.accessibility_manual_review ??= []).push({
                viewport: viewport.width,
                scope: 'Baseline existing Amazon draft card',
                status: 'NOT VERIFIED',
                findings: [finding],
              });
            }
          } else {
            await exerciseMarketplaceDraft({
              page,
              origin,
              fixture,
              check,
              output,
              width: viewport.width,
              report,
              expectedDenials,
              networkErrors,
            });
          }
        }
        if (catalogHandoff) {
          fixture.state.catalogState = 'missing-reference';
          await check(
            'missing Product reference offers exact opportunity review, never another Catalog product',
            async () => {
              await page.goto(economicsUrl);
              await expect(page.locator('body')).toContainText(
                'No linked Catalog product is available',
              );
              await expect(
                page.getByRole('link', { name: 'Open in Catalog', exact: true }),
              ).toHaveCount(0);
              const review = page.getByRole('link', {
                name: 'Review selected opportunity',
                exact: true,
              });
              await expect(review).toHaveAttribute(
                'href',
                `/intelligence/product-opportunities/${fixture.ids.op}`,
              );
              await review.focus();
              await expect(review).toBeFocused();
              await page.addScriptTag({
                path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
              });
              const scan = await review.evaluate(async (element) => {
                const result = await window.axe.run(element.closest('section'), {
                  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
                });
                return {
                  violations: result.violations.map((v) => ({
                    id: v.id,
                    impact: v.impact,
                    targets: v.nodes.map((n) => n.target),
                  })),
                  incomplete: result.incomplete.map((v) => ({
                    id: v.id,
                    targets: v.nodes.map((n) => n.target),
                  })),
                };
              });
              report.accessibility_scans.push({
                viewport: viewport.width,
                scope: 'Economics missing Product fallback',
                ...scan,
              });
              expect(scan.violations).toEqual([]);
              expect(scan.incomplete).toEqual([]);
              expect(
                await page.evaluate(
                  () => document.documentElement.scrollWidth <= window.innerWidth + 1,
                ),
              ).toBe(true);
              await page.screenshot({
                path: path.join(output, `${viewport.width}-missing-product.png`),
                fullPage: true,
              });
              await page.locator('section[aria-labelledby="scope-title"]').screenshot({
                path: path.join(output, `${viewport.width}-missing-product-panel.png`),
              });
              await page.keyboard.press('Enter');
              await expect(page).toHaveURL(
                origin + `/intelligence/product-opportunities/${fixture.ids.op}`,
              );
            },
          );
          for (const [state, status] of [
            ['deleted', 404],
            ['inaccessible', 403],
          ]) {
            fixture.state.catalogState = state;
            await page.goto(economicsUrl);
            await check(
              `${state} Product fails closed at exact Catalog ID and recovers without substitution`,
              async () => {
                const open = page.getByRole('link', { name: 'Open in Catalog', exact: true });
                await expect(open).toHaveAttribute('href', `/catalog/${fixture.ids.product}`);
                await open.focus();
                await page.keyboard.press('Enter');
                await expect(page).toHaveURL(origin + `/catalog/${fixture.ids.product}`);
                await expect(
                  page.getByRole('heading', {
                    name: 'Catalog context is unavailable',
                    exact: true,
                  }),
                ).toBeVisible();
                await expect(page.locator('body')).toContainText('No other product was opened');
                await expect(
                  page.getByRole('heading', { name: fixture.product.name, exact: true }),
                ).toHaveCount(0);
                await expect(
                  page.getByRole('link', { name: 'Review product opportunities', exact: true }),
                ).toHaveAttribute('href', '/intelligence/product-opportunities');
                await expect(
                  page.getByRole('button', { name: 'Start Amazon India draft', exact: true }),
                ).toHaveCount(0);
                await expect.poll(() => networkErrors.length).toBe(2);
                const expected = [
                  { path: `/api/v1/catalog/products/${fixture.ids.product}`, status },
                  { path: `/api/v1/catalog/products/${fixture.ids.product}/readiness`, status },
                ];
                expect([...networkErrors].sort((a, b) => a.path.localeCompare(b.path))).toEqual(
                  expected,
                );
                expectedDenials.push({ state, responses: networkErrors.splice(0) });
                await page.addScriptTag({
                  path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
                });
                const scan = await page.locator('.catalog-page').evaluate(async (element) => {
                  const result = await window.axe.run(element, {
                    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
                  });
                  return {
                    violations: result.violations.map((v) => ({
                      id: v.id,
                      impact: v.impact,
                      targets: v.nodes.map((n) => n.target),
                    })),
                    incomplete: result.incomplete.map((v) => ({
                      id: v.id,
                      targets: v.nodes.map((n) => n.target),
                    })),
                  };
                });
                report.accessibility_scans.push({
                  viewport: viewport.width,
                  scope: `Catalog ${state} Product fallback`,
                  ...scan,
                });
                expect(scan.violations).toEqual([]);
                expect(scan.incomplete).toEqual([]);
                expect(
                  await page.evaluate(
                    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
                  ),
                ).toBe(true);
                await page.screenshot({
                  path: path.join(output, `${viewport.width}-${state}-product.png`),
                  fullPage: true,
                });
                fixture.state.catalogState = 'available';
                await page.getByRole('button', { name: 'Retry', exact: true }).focus();
                await page.keyboard.press('Enter');
                await expect(
                  page.getByRole('heading', { name: fixture.product.name, exact: true }),
                ).toBeVisible();
                await expect(page).toHaveURL(origin + `/catalog/${fixture.ids.product}`);
              },
            );
          }
          await check(
            'negative-state recovery performs no additional write or alternate Product fetch',
            async () => {
              expect(fixture.state.writes).toHaveLength(
                marketplaceHandoff && mode !== 'marketplace-before' ? 3 : 2,
              );
              expect(
                fixture.state.requests
                  .filter((r) => r.path.startsWith('/catalog/products/'))
                  .every((r) => r.path.startsWith(`/catalog/products/${fixture.ids.product}`)),
              ).toBe(true);
            },
          );
        }
      }
      if (mode === 'integrated-replay') {
        await check(
          'integrated actual fixture responses preserve the linked Product and opportunity at every stage',
          async () => {
            for (const stage of [
              'opportunity',
              'supplier_projection',
              'saved_economics',
              'catalog',
            ]) {
              const reads = identityReads.filter((row) => row.stage === stage);
              expect(reads.length).toBeGreaterThan(0);
              for (const row of reads) {
                const missingReference =
                  row.stage === 'supplier_projection' && row.scenario === 'missing-reference';
                expect(row.product_id).toBe(missingReference ? null : fixture.ids.product);
                expect(row.opportunity_id).toBe(fixture.ids.op);
              }
              expect(reads.some((row) => row.product_id === fixture.ids.product)).toBe(true);
            }
          },
        );
      }
      await page.screenshot({
        path: path.join(output, `${viewport.width}-final-workspace.png`),
        fullPage: true,
      });
      expect(fixture.state.unexpected).toEqual([]);
      expect(errors).toEqual([]);
      expect(consoleErrors).toEqual([]);
      expect(networkErrors).toEqual([]);
    } finally {
      await page
        .screenshot({
          path: path.join(output, `${viewport.width}-exit-state.png`),
          fullPage: true,
        })
        .catch(() => {
          (report.evidence_capture_failures ??= []).push({
            viewport: viewport.width,
            operation: 'exit_state_screenshot',
          });
        });
      report.viewports.push({
        width: viewport.width,
        opportunity_handoff_href: handoffHref,
        route_transitions: transitions,
        manual_catalog_reopen:
          mode === 'textarea-contrast' ? null : mode !== 'before' && !catalogHandoff,
        final_route: new URL(page.url()).pathname + new URL(page.url()).search,
        unhandled_fixture_routes: fixture.state.unexpected,
        page_errors: errors,
        console_errors: consoleErrors,
        network_errors: networkErrors,
        expected_denials: expectedDenials,
        fixture_writes: fixture.state.writes,
        identity_reads: identityReads,
        final_focus: await page
          .evaluate(() => ({
            tag: document.activeElement?.tagName,
            id: document.activeElement?.id,
            events: window.__offlineFocus,
          }))
          .catch(() => ({ unavailable: true })),
      });
      await context.close();
      await new Promise((r) => server.close(r));
      report.viewports.at(-1).owned_server_stopped = !server.listening;
    }
  }
  report.status = report.accessibility_manual_review?.length
    ? 'FUNCTIONAL_PASS_ACCESSIBILITY_NOT_VERIFIED'
    : 'PASS';
  if (mode === 'textarea-contrast') {
    const rows = report.textarea_contrast || [];
    report.contrast_summary = Object.fromEntries(
      ['PASS', 'FAIL', 'NOT VERIFIED', 'NOT APPLICABLE'].map((status) => [
        status,
        rows.filter((r) => r.status === status).length,
      ]),
    );
    const axeFailures = report.accessibility_scans.some((s) => s.violations.length);
    report.status =
      report.contrast_summary.FAIL || axeFailures
        ? 'CONTRAST_FAIL'
        : report.contrast_summary['NOT VERIFIED']
          ? 'CONTRAST_NOT_VERIFIED'
          : 'MEASURED_SC_1_4_3_PASS_AXE_INCOMPLETE';
    if (report.status === 'CONTRAST_FAIL') process.exitCode = 1;
  }
} catch (error) {
  report.status = 'FAIL';
  report.error = error.message;
  process.exitCode = 1;
} finally {
  await browser.close();
  report.owned_browser_stopped = !browser.isConnected();
  await fs.writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
}
console.log(
  JSON.stringify(
    {
      status: report.status,
      mode,
      artifact_directory: report.artifact_directory,
      checks_passed: report.checks.length,
      viewports: report.viewports.map((v) => ({
        width: v.width,
        page_errors: v.page_errors.length,
        console_errors: v.console_errors.length,
        network_errors: v.network_errors.length,
        unhandled_fixture_routes: v.unhandled_fixture_routes.length,
        owned_server_stopped: v.owned_server_stopped,
      })),
      accessibility_scans: report.accessibility_scans.map((s) => ({
        viewport: s.viewport,
        violations: s.violations.length,
        incomplete: s.incomplete.length,
      })),
      external_requests_blocked: report.external_requests_blocked.length,
      owned_browser_stopped: report.owned_browser_stopped,
      error: report.error ?? null,
      accessibility_manual_review: report.accessibility_manual_review?.length ?? 0,
      contrast_summary: report.contrast_summary,
    },
    null,
    2,
  ),
);
