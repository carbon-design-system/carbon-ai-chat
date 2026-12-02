/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Tests: Carbon AI Chat — Theming / Brand color override, detailed behavior.
 *
 * Runs against both the React and Web Components examples. Each project
 * checks the same behavior through its own host application.
 *
 * Covers this example's one concern — a page with no Carbon CSS moves every
 * blue brand token to purple at `:root` — plus the baseline: it mounts with
 * no console errors and completes one message round-trip.
 *
 * The sweep is checked three ways, since a missed token isn't always visible:
 * no root token is blue outside the semantic exclusions; every blue fallback
 * the mounted chat reads is defined at the root; and the rendered link,
 * buttons, focus, and send icon are purple. "Blue" is a hue test, not a
 * palette match, so a tint between palette steps or a minified `rgba()` is
 * still caught.
 */

import AxeBuilder from '@axe-core/playwright';
import { PageObjectId } from '@carbon/ai-chat/server';
import type { Page } from '@playwright/test';
import { expect, openExample, test, waitForChatReady } from '../helpers';

// Semantic colors, not brand colors. The example README lists the same set.
const EXCLUDED = [
  'notification-background-info',
  'status-blue',
  'support-info',
  'support-info-inverse',
  'syntax-constant',
  'syntax-keyword',
  'syntax-label-name',
  'syntax-link',
  'syntax-local',
  'syntax-modifier',
  'syntax-name',
  'syntax-operator-keyword',
  'syntax-special',
  'syntax-standard',
  'syntax-variable',
  'syntax-variable-name',
  'tag-background-blue',
  'tag-border-blue',
  'tag-color-blue',
  'tag-hover-blue',
];

// The brand steps the rendered states should use, as computed colors.
const PURPLE_60 = 'rgb(138, 63, 252)';
const PURPLE_60_HOVER = 'rgb(120, 34, 251)';
const PURPLE_70 = 'rgb(105, 41, 196)';

/**
 * Installs `window.isBlue(value)` in the page. It paints the value into a
 * 1×1 canvas to get sRGB for any CSS color, then flags HSL hue 210°–240° with
 * saturation over 0.25: Carbon's blues, but not its cyans, purples, or grays.
 */
async function installHueTest(page: Page) {
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    (window as unknown as { isBlue: (value: string) => boolean }).isBlue = (
      value: string
    ) => {
      // A `var()` passes `CSS.supports` but isn't a color the canvas can
      // paint; its own fallback is read as a separate reference.
      if (value.includes('var(') || !CSS.supports('color', value)) {
        return false;
      }
      context.clearRect(0, 0, 1, 1);
      // A value the canvas rejects leaves this transparent, so it reads as
      // not blue rather than as the last color painted.
      context.fillStyle = 'transparent';
      context.fillStyle = value;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      if (a === 0) {
        return false;
      }
      const max = Math.max(r, g, b) / 255;
      const min = Math.min(r, g, b) / 255;
      const lightness = (max + min) / 2;
      const delta = max - min;
      if (delta === 0) {
        return false;
      }
      const saturation = delta / (1 - Math.abs(2 * lightness - 1));
      const [rn, gn, bn] = [r / 255, g / 255, b / 255];
      let hue;
      if (max === rn) {
        hue = ((gn - bn) / delta) % 6;
      } else if (max === gn) {
        hue = (bn - rn) / delta + 2;
      } else {
        hue = (rn - gn) / delta + 4;
      }
      hue = (hue * 60 + 360) % 360;
      return hue >= 210 && hue <= 240 && saturation > 0.25;
    };
  });
}

test.beforeEach(async ({ page }) => {
  await openExample(page);
  await waitForChatReady(page, PageObjectId.INPUT);
  await installHueTest(page);
});

async function sendBrand(page: Page) {
  await page.getByTestId(PageObjectId.INPUT).fill('brand');
  await page.getByRole('button', { name: /send/i }).click();
  await expect(
    page
      .getByTestId(PageObjectId.MAIN_PANEL)
      .getByRole('link', { name: 'Carbon color tokens' })
  ).toBeVisible();
}

test('keeps the white base', async ({ page }) => {
  // Resolved through a probe element, so a minified `#fff` reads the same as
  // `#ffffff`.
  const root = await page.evaluate(() =>
    ['--cds-background', '--cds-layer-01', '--cds-support-error'].map(
      (name) => {
        const probe = document.createElement('span');
        probe.style.color = `var(${name})`;
        document.body.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      }
    )
  );
  expect(root).toEqual([
    'rgb(255, 255, 255)',
    'rgb(244, 244, 244)',
    'rgb(218, 30, 40)',
  ]);
});

test('root tokens hold no blue', async ({ page }) => {
  const { checked, blue } = await page.evaluate((excluded) => {
    const isBlue = (window as unknown as { isBlue: (v: string) => boolean })
      .isBlue;
    const tokens = new Map<string, string>();
    const visit = (rules: CSSRuleList) => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSStyleRule && rule.selectorText === ':root') {
          for (const name of Array.from(rule.style)) {
            if (name.startsWith('--cds-')) {
              tokens.set(name, rule.style.getPropertyValue(name).trim());
            }
          }
        } else if (rule instanceof CSSMediaRule) {
          // Only rules that apply now. The theme also writes system colors
          // for forced-colors mode, which is off here.
          if (matchMedia(rule.conditionText).matches) {
            visit(rule.cssRules);
          }
        } else if ('cssRules' in rule) {
          visit((rule as CSSGroupingRule).cssRules);
        }
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        // A cross-origin sheet, such as the font stylesheet, hides its rules.
        continue;
      }
      visit(rules);
    }
    return {
      checked: [...tokens.keys()],
      blue: [...tokens]
        .filter(
          ([name, value]) =>
            !excluded.includes(name.slice('--cds-'.length)) && isBlue(value)
        )
        .map(([name, value]) => `${name}: ${value}`),
    };
  }, EXCLUDED);
  // The theme map wrote its tokens, so the check below had something to read.
  expect(checked).toEqual(
    expect.arrayContaining([
      '--cds-interactive',
      '--cds-focus',
      '--cds-button-primary',
    ])
  );
  expect(blue).toEqual([]);
});

test('chat reads no blue fallback', async ({ page }) => {
  await sendBrand(page);
  const { fallbacks, uncovered } = await page.evaluate((excluded) => {
    const isBlue = (window as unknown as { isBlue: (v: string) => boolean })
      .isBlue;
    const texts: string[] = [];
    const collectSheets = (sheets: Iterable<CSSStyleSheet>) => {
      for (const sheet of sheets) {
        try {
          for (const rule of Array.from(sheet.cssRules)) {
            texts.push(rule.cssText);
          }
        } catch {
          // A cross-origin sheet hides its rules.
        }
      }
    };
    collectSheets(Array.from(document.styleSheets));
    collectSheets(document.adoptedStyleSheets);
    const walk = (root: Document | ShadowRoot) => {
      for (const element of Array.from(root.querySelectorAll('*'))) {
        const shadow = element.shadowRoot;
        if (shadow) {
          collectSheets(shadow.adoptedStyleSheets);
          for (const style of Array.from(shadow.querySelectorAll('style'))) {
            texts.push(style.textContent ?? '');
          }
          walk(shadow);
        }
      }
    };
    walk(document);

    const rootStyle = getComputedStyle(document.documentElement);
    const found = new Set<string>();
    const missing = new Set<string>();
    // A zero-width match, so a `var()` nested in another's fallback is read
    // too.
    const pattern =
      /(?=var\(\s*--cds-([\w-]+)\s*,\s*([^,()]+(?:\([^()]*\))?)\s*\))/g;
    for (const text of texts) {
      for (const [, token, fallback] of text.matchAll(pattern)) {
        if (!isBlue(fallback.trim())) {
          continue;
        }
        found.add(token);
        if (
          !excluded.includes(token) &&
          !rootStyle.getPropertyValue(`--cds-${token}`).trim()
        ) {
          missing.add(`--cds-${token}, ${fallback.trim()}`);
        }
      }
    }
    return { fallbacks: [...found], uncovered: [...missing] };
  }, EXCLUDED);
  // The chat does read blue fallbacks, so the check below had some to test.
  expect(fallbacks).toEqual(
    expect.arrayContaining(['interactive', 'button-primary'])
  );
  expect(uncovered).toEqual([]);
});

test('states use the brand ramp', async ({ page }) => {
  // An empty input disables send and paints its icon gray, so type first.
  await page.getByTestId(PageObjectId.INPUT).fill('brand');
  await expect(
    page.getByTestId(PageObjectId.INPUT_SEND).locator('svg')
  ).toHaveCSS('fill', PURPLE_60);
  await page.getByRole('button', { name: /send/i }).click();

  const panel = page.getByTestId(PageObjectId.MAIN_PANEL);
  const link = panel.getByRole('link', { name: 'Carbon color tokens' });
  await expect(link).toHaveCSS('color', PURPLE_60);
  await link.hover();
  await expect(link).toHaveCSS('color', PURPLE_70);

  const primary = panel.getByRole('button', { name: 'Show the text reply' });
  const tertiary = panel.getByRole('button', {
    name: 'Show the brand reply again',
  });
  await expect(primary).toHaveCSS('background-color', PURPLE_60);
  await expect(tertiary).toHaveCSS('color', PURPLE_60);
  await expect(tertiary).toHaveCSS('border-top-color', PURPLE_60);
  await primary.hover();
  await expect(primary).toHaveCSS('background-color', PURPLE_60_HOVER);
  await tertiary.hover();
  await expect(tertiary).toHaveCSS('background-color', PURPLE_60_HOVER);

  // Keyboard focus: the primary button follows the link in tab order. A
  // focused button draws its ring as a `focus` border, not an outline.
  await page.mouse.move(0, 0);
  await link.focus();
  await expect(link).toHaveCSS('outline-color', PURPLE_60);
  await page.keyboard.press('Tab');
  await expect(primary).toBeFocused();
  await expect(primary).toHaveCSS('border-top-color', PURPLE_60);
});

test('completes the brand reply in readable contrast', async ({ page }) => {
  await sendBrand(page);
  // Theming changes colors, so the scan checks contrast only, across the
  // host page and the chat. A rule outside color would test the chat, not
  // this example.
  const results = await new AxeBuilder({ page })
    .withRules(['color-contrast'])
    .analyze();
  expect(results.violations).toEqual([]);
});
