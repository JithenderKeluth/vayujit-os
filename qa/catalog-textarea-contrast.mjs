// Supplemental rendered text-contrast measurement. Does not replace/suppress axe.
import path from 'node:path';
import { createRequire } from 'node:module';
import { expect } from '@playwright/test';
import { resolveContrast, waitForTransitions } from './wp7br1-contrast.mjs';

export function resolveTextareaPaint(rendered, selected = false) {
  if (
    rendered.ancestors.some(
      (a) => a.filter !== 'none' || a.backdropFilter !== 'none' || a.mixBlendMode !== 'normal',
    )
  )
    return {
      status: 'NOT VERIFIED',
      reason: 'A rendered filter/backdrop/blend requires separate pixel compositing analysis.',
    };
  const base = { ...rendered, color: rendered.textFillColor || rendered.color };
  if (!selected) return resolveContrast(base);
  return resolveContrast({
    ...base,
    color: rendered.selection.color,
    ancestors: [
      {
        backgroundColor: rendered.selection.backgroundColor,
        backgroundImage: 'none',
        opacity: '1',
      },
      ...rendered.ancestors,
    ],
  });
}

export async function exerciseTextareaContrast({ page, fixture, report, check, output, width }) {
  const card = page.locator('#catalog-draft-amazon_in');
  await expect(
    page.getByRole('heading', { name: fixture.product.name, exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Start Amazon India draft', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(card.getByLabel('Description', { exact: true })).toBeVisible();
  await card.getByLabel('Currency (for example INR)', { exact: true }).fill('INR');
  await card.getByRole('button', { name: 'Save draft', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => fixture.state.draft?.version).toBe(2);
  await expect(card.getByRole('button', { name: 'Save draft', exact: true })).toBeEnabled();
  await page.reload();
  await expect(card.getByLabel('Currency (for example INR)', { exact: true })).toHaveValue('INR');
  await page.evaluate(() => document.fonts.ready);
  await page.addScriptTag({ path: createRequire(import.meta.url).resolve('axe-core/axe.min.js') });
  report.browser_version = page.context().browser().version();
  report.textarea_contrast ??= [];
  const targets = [
    { name: 'description', selector: '#catalog-draft-amazon_in textarea[maxlength="20000"]' },
    { name: 'compliance', selector: '#catalog-draft-amazon_in textarea[spellcheck="false"]' },
  ];
  async function measure(target, state) {
    const element = page.locator(target.selector);
    await element.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
    const settled = await waitForTransitions(element);
    const rendered = await element.evaluate((el) => {
      const cs = getComputedStyle(el),
        r = el.getBoundingClientRect(),
        selection = getComputedStyle(el, '::selection'),
        ancestors = [];
      for (let a = el; a; a = a.parentElement) {
        const s = getComputedStyle(a);
        ancestors.push({
          tag: a.tagName,
          backgroundColor: s.backgroundColor,
          backgroundImage: s.backgroundImage,
          opacity: s.opacity,
          filter: s.filter,
          backdropFilter: s.backdropFilter,
          mixBlendMode: s.mixBlendMode,
        });
      }
      const left = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft) + 2;
      const right = r.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight) - 18;
      const top =
        r.top +
        parseFloat(cs.borderTopWidth) +
        parseFloat(cs.paddingTop) +
        parseFloat(cs.fontSize) / 2;
      const hits = [];
      for (const x of [left, (left + right) / 2, right])
        for (const y of [
          top,
          r.top + r.height / 2,
          r.bottom - parseFloat(cs.paddingBottom) - parseFloat(cs.borderBottomWidth) - 2,
        ]) {
          const hit = document.elementFromPoint(x, y);
          hits.push({ x, y, tag: hit?.tagName, inside: hit === el || el.contains(hit) });
        }
      return {
        color: cs.color,
        textFillColor: cs.webkitTextFillColor,
        fontSize: parseFloat(cs.fontSize),
        fontWeight: parseInt(cs.fontWeight),
        fontFamily: cs.fontFamily,
        textShadow: cs.textShadow,
        disabled: el.disabled,
        readOnly: el.readOnly,
        placeholder: el.getAttribute('placeholder'),
        focused: document.activeElement === el,
        hovered: el.matches(':hover'),
        htmlInvalid: el.matches(':invalid'),
        visible:
          r.width > 0 &&
          r.height > 0 &&
          r.left >= 0 &&
          r.right <= innerWidth &&
          r.top >= 0 &&
          r.bottom <= innerHeight,
        obscured: hits.some((x) => !x.inside),
        hits,
        ancestors,
        valueLength: el.value.length,
        selectionStart: el.selectionStart,
        selectionEnd: el.selectionEnd,
        selection: { color: selection.color, backgroundColor: selection.backgroundColor },
        rect: { width: r.width, height: r.height },
        viewport: { width: innerWidth, height: innerHeight, dpr: window.devicePixelRatio },
        theme: document.documentElement.dataset.theme || 'default',
        padding: {
          left: parseFloat(cs.paddingLeft),
          right: parseFloat(cs.paddingRight),
          top: parseFloat(cs.paddingTop),
          bottom: parseFloat(cs.paddingBottom),
        },
        border: { left: parseFloat(cs.borderLeftWidth), top: parseFloat(cs.borderTopWidth) },
      };
    });
    const selected = state === 'selected-text';
    const base = resolveTextareaPaint(rendered);
    const resolved = settled
      ? resolveTextareaPaint(rendered, selected)
      : { status: 'NOT VERIFIED', reason: 'A rendered animation/transition did not settle.' };
    const filename = `${width}-${target.name}-${state}.png`;
    const buffer = await element.screenshot({
      path: path.join(output, filename),
      scale: 'css',
      caret: 'initial',
    });
    const pixels = await page.evaluate(
      async ({ png, padding, border, foreground, background, baseBackground }) => {
        const img = new window.Image();
        img.src = 'data:image/png;base64,' + png;
        await img.decode();
        const canvas = new window.OffscreenCanvas(img.naturalWidth, img.naturalHeight),
          ctx = canvas.getContext('2d', { colorSpace: 'srgb' });
        ctx.drawImage(img, 0, 0);
        const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height, {
          colorSpace: 'srgb',
        });
        const at = (x, y) => {
          x = Math.max(0, Math.min(width - 1, Math.round(x)));
          y = Math.max(0, Math.min(height - 1, Math.round(y)));
          const i = (y * width + x) * 4;
          return { x, y, rgba: [...data.slice(i, i + 4)] };
        };
        const samples = [
          at(border.left + padding.left / 2, border.top + padding.top / 2),
          at(width - padding.right / 2 - 3, border.top + padding.top / 2),
          at(border.left + padding.left / 2, height - padding.bottom / 2 - 3),
        ];
        const near = (color, expected) =>
          expected &&
          color.slice(0, 3).every((v, i) => Math.abs(v - expected[i]) <= 1) &&
          color[3] === 255;
        let foregroundPixels = 0,
          backgroundPixels = 0;
        for (let y = Math.ceil(border.top + padding.top); y < height - padding.bottom - 2; y++)
          for (let x = Math.ceil(border.left + padding.left); x < width - padding.right - 3; x++) {
            const i = (y * width + x) * 4,
              c = [...data.slice(i, i + 4)];
            if (near(c, foreground)) foregroundPixels++;
            if (near(c, background)) backgroundPixels++;
          }
        return {
          width,
          height,
          paddingSamples: samples,
          paddingMatchesBase: samples.every((s) => near(s.rgba, baseBackground)),
          foregroundPixels,
          backgroundPixels,
          method:
            'Native Chrome screenshot PNG decoded in an offscreen sRGB canvas; no DOM/CSS or image modifications.',
        };
      },
      {
        png: buffer.toString('base64'),
        padding: rendered.padding,
        border: rendered.border,
        foreground: resolved.effective_foreground,
        background: resolved.background,
        baseBackground: base.background,
      },
    );
    let disposition = resolved;
    const selectionVisible = rendered.focused && rendered.selectionEnd > rendered.selectionStart;
    const stateVerified =
      state === 'normal'
        ? !rendered.focused && !rendered.hovered
        : state === 'hover'
          ? !rendered.focused && rendered.hovered
          : state === 'selected-text'
            ? selectionVisible &&
              rendered.selectionStart === 0 &&
              rendered.selectionEnd === rendered.valueLength
            : rendered.focused && !rendered.hovered && !selectionVisible;
    if (!stateVerified)
      disposition = {
        ...resolved,
        status: 'NOT VERIFIED',
        reason: 'The requested interaction state was not present in the rendered sample.',
      };
    if (
      resolved.ratio !== undefined &&
      (!pixels.paddingMatchesBase || (selected && pixels.backgroundPixels === 0))
    )
      disposition = {
        ...resolved,
        status: 'NOT VERIFIED',
        reason:
          'Screenshot pixels do not corroborate the computed flat background/selection paint.',
      };
    const axe = await element.evaluate(async (el) => {
      const data = await window.axe.run(el, {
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
      scope: `Textarea ${target.name} / ${state}`,
      ...axe,
    });
    report.textarea_contrast.push({
      viewport: width,
      selector: target.selector,
      control: target.name,
      state,
      stateVerified,
      ...disposition,
      rendered,
      pixels,
      screenshot: filename,
      scope:
        'SC 1.4.3 value/selected text only; not border/focus-indicator or full control conformance.',
    });
  }
  for (const target of targets) {
    const el = page.locator(target.selector);
    await el.focus();
    await page.keyboard.press('End');
    await page.keyboard.press('Tab');
    await page.mouse.move(1, 1);
    await measure(target, 'normal');
    await el.hover();
    await measure(target, 'hover');
    await el.focus();
    await page.keyboard.press('End');
    await page.mouse.move(1, 1);
    await measure(target, 'focused');
    await page.keyboard.press('ControlOrMeta+A');
    await measure(target, 'selected-text');
  }
  await page.locator(targets[1].selector).focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('{');
  await card.getByRole('button', { name: 'Save draft', exact: true }).focus();
  await page.keyboard.press('Enter');
  const validationAlert = page
    .getByRole('alert')
    .filter({ hasText: 'Compliance details must be valid JSON' });
  await expect(validationAlert).toBeVisible();
  const errorScreenshot = `${width}-invalid-json-alert.png`;
  await validationAlert.screenshot({ path: path.join(output, errorScreenshot) });
  (report.validation_error_evidence ??= []).push({
    viewport: width,
    screenshot: errorScreenshot,
    message: 'Compliance details must be valid JSON before saving the draft.',
  });
  for (const target of targets) {
    await page.locator(target.selector).focus();
    await page.keyboard.press('End');
    await page.mouse.move(1, 1);
    await measure(target, 'validation-error-focused');
  }
  await check(
    'textarea reproduction uses exact Product/destination, invalid JSON remains local, and no approval/provider mutation occurs',
    async () => {
      expect(new URL(page.url()).pathname).toBe(`/catalog/${fixture.ids.product}`);
      expect(new URL(page.url()).hash).toBe('#catalog-draft-amazon_in');
      expect(fixture.state.writes.map((w) => w.operation)).toEqual([
        'save_fixture_local_listing_draft',
        'save_fixture_local_draft_currency',
      ]);
      expect(fixture.state.draft.readiness_state).toBe('BLOCKED');
      expect(fixture.state.draft.human_review_state).toBe('not_reviewed');
    },
  );
}
