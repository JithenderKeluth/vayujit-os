// Extension of the one offline handoff fixture; no additional server, database or provider.
import { expect } from '@playwright/test';
import { createRequire } from 'node:module';
import path from 'node:path';

export async function exerciseMarketplaceDraft({
  page,
  origin,
  fixture,
  check,
  output,
  width,
  report,
  expectedDenials,
  networkErrors,
}) {
  const catalog = origin + `/catalog/${fixture.ids.product}`;
  const preparation = origin + `/products/${fixture.ids.product}/channels`;
  const screenshot = (name, element = page) =>
    element.screenshot({
      path: path.join(output, `${width}-${name}.png`),
      ...(element === page ? { fullPage: true } : {}),
    });
  async function scan(locator, scope) {
    await page.addScriptTag({
      path: createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
    });
    const result = await locator.evaluate(async (element) => {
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
        })),
      };
    });
    report.accessibility_scans.push({ viewport: width, scope, ...result });
    expect(result.violations).toEqual([]);
    for (const pending of result.incomplete) {
      for (const target of pending.targets) {
        const node = page.locator(target.join(' '));
        await node.scrollIntoViewIfNeeded();
        await node.focus();
        const exposed = await node.evaluate(async (element) => {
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
          viewport: width,
          scope: scope + ' / exposed ' + target.join(' '),
          ...exposed,
        });
        expect(exposed.violations).toEqual([]);
        if (exposed.incomplete.length) {
          const evidence = `${width}-a11y-exposure-${report.accessibility_scans.length}.png`;
          await node.screenshot({ path: path.join(output, evidence) });
          (report.accessibility_manual_review ??= []).push({
            viewport: width,
            scope,
            target,
            status: 'NOT VERIFIED',
            reason:
              'Unmodified axe remains incomplete after scrolling and keyboard focus; not an accessibility PASS.',
            findings: exposed.incomplete,
            screenshot: evidence,
          });
        }
      }
    }
  }
  async function exactProduct() {
    await expect(
      page.getByRole('heading', { name: fixture.product.name, exact: true }),
    ).toBeVisible();
    expect(new URL(page.url()).pathname).toBe(`/catalog/${fixture.ids.product}`);
  }

  await check(
    'selected Flipkart destination reaches its exact Product card by keyboard and survives reload',
    async () => {
      await expect(page).toHaveURL(catalog + '#catalog-draft-flipkart');
      await exactProduct();
      const card = page.locator('#catalog-draft-flipkart');
      await expect(card).toContainText('Selected destination: Flipkart');
      await expect(card).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(
        card.getByRole('button', { name: 'Start Flipkart draft', exact: true }),
      ).toBeFocused();
      await page.reload();
      await expect(page).toHaveURL(catalog + '#catalog-draft-flipkart');
      await expect(card).toBeFocused();
      await exactProduct();
      await scan(card, 'Selected Flipkart local draft card');
      await screenshot('flipkart-draft-target', card);
      expect(fixture.state.writes).toHaveLength(2);
    },
  );

  await check(
    'Amazon preparation identifies actionable local blockers without claiming account authorization',
    async () => {
      await page.getByRole('link', { name: 'Marketplace readiness', exact: true }).focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(preparation);
      const row = page
        .getByRole('row')
        .filter({ has: page.getByRole('rowheader', { name: 'amazon', exact: true }) });
      await expect(row).toContainText('Not connected');
      await expect(row).toContainText('currency');
      await expect(row).toContainText('No persisted marketplace listing');
      await expect(page.locator('body')).toContainText(
        'live account authorization and execution permission are separate',
      );
      const link = row.getByRole('link', { name: 'Prepare local draft for amazon', exact: true });
      await expect(link).toHaveAttribute(
        'href',
        `/catalog/${fixture.ids.product}#catalog-draft-amazon_in`,
      );
      await link.focus();
      await page.keyboard.press('Shift+Tab');
      await expect(link).not.toBeFocused();
      await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
      await scan(link, 'Amazon destination preparation action');
      await screenshot('marketplace-prerequisites');
      await page.keyboard.press('Enter');
      await exactProduct();
      await expect(page.locator('#catalog-draft-amazon_in')).toBeFocused();
    },
  );

  await check(
    'missing currency can be corrected on the selected local draft and reload remains blocked and unreviewed',
    async () => {
      const card = page.locator('#catalog-draft-amazon_in');
      await expect(card).toContainText('Selected destination: Amazon India');
      await expect(card).toContainText('currency');
      await expect(card.getByRole('button', { name: 'Approve as HUMAN', exact: true })).toHaveCount(
        0,
      );
      await page.keyboard.press('Tab');
      await expect(card.getByLabel('Title', { exact: true })).toBeFocused();
      for (const label of [
        'Description',
        'Category',
        'Image reference (private product preview)',
        'Intended price (estimate, not profit)',
        'Currency (for example INR)',
      ]) {
        await page.keyboard.press('Tab');
        await expect(card.getByLabel(label, { exact: true })).toBeFocused();
      }
      await page.keyboard.type('INR');
      await page.keyboard.press('Tab');
      await expect(card.getByLabel('Compliance JSON', { exact: true })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(card.getByRole('button', { name: 'Save draft', exact: true })).toBeFocused();
      const saved = page.waitForResponse(
        (r) =>
          r.request().method() === 'PATCH' &&
          new URL(r.url()).pathname === `/api/v1/catalog/listing-drafts/${fixture.ids.draft}`,
      );
      await page.keyboard.press('Enter');
      expect((await saved).status()).toBe(200);
      await expect(card.getByRole('button', { name: 'Save draft', exact: true })).toBeEnabled();
      await page.reload();
      await exactProduct();
      await expect(page).toHaveURL(catalog + '#catalog-draft-amazon_in');
      await expect(card).toBeFocused();
      await expect(card.getByLabel('Currency (for example INR)', { exact: true })).toHaveValue(
        'INR',
      );
      expect(fixture.state.draft.product_id).toBe(fixture.ids.product);
      expect(fixture.state.draft.channel).toBe('amazon_in');
      expect(fixture.state.draft.version).toBe(2);
      expect(fixture.state.draft.missing_fields).toEqual([
        'images',
        'intended_price',
        'compliance_information',
      ]);
      expect(fixture.state.draft.intended_price_amount).toBe(null);
      expect(fixture.state.draft.human_review_state).toBe('not_reviewed');
      expect(fixture.state.draft.readiness_state).toBe('BLOCKED');
      await expect(card.getByRole('button', { name: 'Approve as HUMAN', exact: true })).toHaveCount(
        0,
      );
      await scan(card, 'Selected Amazon draft with unresolved prerequisites');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBe(true);
      await screenshot('amazon-draft-currency-saved', card);
    },
  );

  if (report.mode === 'integrated-replay') {
    await check(
      'integrated visible readiness, HUMAN review, provider authorization and publishing remain distinct',
      async () => {
        await expect(page.locator('body')).toContainText('BLOCKED');
        await expect(page.locator('body')).toContainText('not seller account connection');
        await page.getByRole('link', { name: 'Marketplace readiness', exact: true }).focus();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(preparation);
        await page.reload();
        const row = page
          .getByRole('row')
          .filter({ has: page.getByRole('rowheader', { name: 'amazon', exact: true }) });
        await expect(
          page.getByRole('heading', {
            name: fixture.product.name + ' — marketplace preparation',
            exact: true,
          }),
        ).toBeVisible();
        await expect(row).toContainText('incomplete');
        await expect(row).toContainText('HUMAN review: not_reviewed');
        await expect(row).toContainText('Not connected — no seller account recorded');
        await expect(row).toContainText('No persisted marketplace listing');
        await expect(row).toContainText('Missing: images, intended_price, compliance_information');
        await expect(page.locator('body')).toContainText(
          'live account authorization and execution permission are separate',
        );
        (report.gate_observations ??= []).push({
          viewport: width,
          product_id: fixture.ids.product,
          destination: 'amazon_in',
          local_readiness: 'BLOCKED / incomplete',
          human_review: 'not_reviewed',
          provider_authorization: 'Not connected — no seller account recorded',
          publishing: 'No persisted marketplace listing',
          persistence: 'simulated fixture reload only',
        });
        await screenshot('integrated-separate-gates');
        const link = row.getByRole('link', { name: 'Prepare local draft for amazon', exact: true });
        await link.focus();
        await page.keyboard.press('Enter');
        await exactProduct();
        await expect(page).toHaveURL(catalog + '#catalog-draft-amazon_in');
        await expect(page.locator('#catalog-draft-amazon_in')).toBeFocused();
        expect(fixture.state.writes).toHaveLength(3);
      },
    );
  }

  await check(
    'unsupported destination reference does not silently select Amazon or Flipkart',
    async () => {
      await page.goto(catalog + '#catalog-draft-meesho');
      await exactProduct();
      await expect(page.locator('body')).toContainText('No other destination was selected');
      await expect(page.getByText(/Selected destination:/)).toHaveCount(0);
      await expect(page.locator('#catalog-draft-meesho')).toHaveCount(0);
      await screenshot('unsupported-draft-destination');
      expect(fixture.state.writes).toHaveLength(3);
    },
  );

  for (const [state, status] of [
    ['deleted', 404],
    ['inaccessible', 403],
  ]) {
    fixture.state.catalogState = state;
    await check(
      `marketplace preparation ${state} Product fails closed without an alternate Product or destination`,
      async () => {
        await page.goto(preparation);
        await expect(
          page.getByRole('heading', { name: 'Product Channel is unavailable', exact: true }),
        ).toBeVisible();
        await expect(page.getByRole('link', { name: /Prepare local draft/ })).toHaveCount(0);
        await expect(
          page.getByRole('heading', {
            name: fixture.product.name + ' — marketplace preparation',
            exact: true,
          }),
        ).toHaveCount(0);
        await expect.poll(() => networkErrors.length).toBe(1);
        expect(networkErrors).toEqual([
          { path: `/api/v1/catalog/products/${fixture.ids.product}`, status },
        ]);
        expectedDenials.push({ state: 'preparation-' + state, responses: networkErrors.splice(0) });
        expect(new URL(page.url()).pathname).toBe(`/products/${fixture.ids.product}/channels`);
        expect(fixture.state.writes).toHaveLength(3);
        await screenshot('marketplace-' + state + '-product');
      },
    );
  }
  fixture.state.catalogState = 'available';
  await page.goto(catalog + '#catalog-draft-amazon_in');
  await exactProduct();
  await expect(page.locator('#catalog-draft-amazon_in')).toBeFocused();
}
