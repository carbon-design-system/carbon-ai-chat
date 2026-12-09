/*
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Proves one leaf renders and updates through global and scoped registries.
 * This Web Components-only example uses a fresh page for native and polyfill
 * modes because loading the polyfill replaces browser globals. It deliberately
 * does not mount the React chat tree. The negative case checks the document
 * creation API React uses.
 */
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, openExample, test } from '../helpers';

for (const mode of ['native', 'polyfill']) {
  test.describe(mode, () => {
    test.beforeEach(async ({ page }) => {
      await openExample(page);
      await page.getByRole('link', { name: `Use ${mode} registry` }).click();
      await expect(
        page.getByRole('button', { name: 'Loop both indicators' })
      ).toBeEnabled();
    });

    test('renders both leaves while keeping the scoped name private', async ({
      page,
    }) => {
      await expect(
        page.getByRole('heading', { name: 'Scoped registry leaf component' })
      ).toBeVisible();
      await expect(
        page.getByRole('status', { name: 'Registration result' })
      ).toHaveText('The private tag is absent from the global registry.');
      await expect(page.locator('#mode')).toHaveText(
        mode === 'native'
          ? 'Native (customElementRegistry)'
          : 'Polyfill (registry)'
      );
      await expect(page.locator('#global svg')).toBeVisible();
      await expect(page.locator('#scoped svg')).toBeVisible();
      expect(
        await page.evaluate(() => ({
          privateDefinition:
            customElements.get('demo-private-processing') !== undefined,
          documentInstanceRendered:
            document.createElement('demo-private-processing').shadowRoot !==
            null,
          scopedInstanceRendered:
            document.querySelector('#scoped')!.shadowRoot!.firstElementChild!
              .shadowRoot !== null,
        }))
      ).toEqual({
        privateDefinition: false,
        documentInstanceRendered: false,
        scopedInstanceRendered: true,
      });
    });

    test('updates both leaves from the keyboard toggle', async ({ page }) => {
      const toggle = page.getByRole('button', { name: 'Loop both indicators' });
      await expect.poll(() => loopValues(page)).toEqual([true, true]);
      await toggle.focus();
      await expect(toggle).toBeFocused();
      await page.keyboard.press('Space');
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await expect.poll(() => loopValues(page)).toEqual([false, false]);
      await page.keyboard.press('Enter');
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      await expect.poll(() => loopValues(page)).toEqual([true, true]);
      const result = await new AxeBuilder({ page })
        .include('main')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(result.violations).toEqual([]);
    });
  });
}

function loopValues(page: Page) {
  return page.evaluate(() => {
    const global = document.querySelector(
      'demo-global-processing'
    ) as HTMLElement & { loop: boolean };
    const scoped = document.querySelector('#scoped')!.shadowRoot!
      .firstElementChild as HTMLElement & { loop: boolean };
    return [global.loop, scoped.loop];
  });
}
