/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/** Browser fixtures and setup helpers shared by Vite example suites. */
import { expect, test as base, type Page } from '@playwright/test';

import { urlVariable } from '../targets';

export const test = base.extend<{ target: string }>({
  // Set by each suite or project config; never meant to be read unset.
  target: [undefined as unknown as string, { option: true }],
  baseURL: [
    async ({ target }, playWrightUse) => {
      const url = process.env[urlVariable(target)];
      if (!url) {
        throw new Error(`The ${target} example server did not report its URL.`);
      }
      await playWrightUse(url);
    },
    { option: true },
  ],
  page: async ({ page, target }, playWrightUse) => {
    const errors: string[] = [];
    page.on('console', (message) => {
      // Vite may reload a cold page after its dependency optimizer changes.
      if (
        message.type() === 'error' &&
        !message.text().includes('504 (Outdated Optimize Dep)')
      ) {
        errors.push(message.text());
      }
    });
    page.on('pageerror', (error) => errors.push(String(error)));
    const coverage = process.env.CAIC_E2E_COVERAGE
      ? await import('../coverage')
      : undefined;
    await coverage?.startCoverage(page);
    await playWrightUse(page);
    await coverage?.stopCoverage(page, target);
    expect(errors).toEqual([]);
    // Every test ends on a page with no built-in launcher, whether it left
    // the chat open or closed.
    await expectNoBuiltInLauncher(page);
  },
});

export { expect };

export async function openExample(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
}

/**
 * Asserts the chat draws no launcher of its own. Examples open the chat from
 * their own controls, or keep it open. The shared `page` fixture runs this at
 * the end of every test; call it after closing the chat too.
 */
export async function expectNoBuiltInLauncher(page: Page) {
  // Match the tag by suffix, so a prefixed build such as the Angular
  // example's `acme-` copy is checked too. Walk open shadow roots, where the
  // chat renders its views.
  const found = await page.evaluate(() => {
    const names: string[] = [];
    const visit = (root: Document | ShadowRoot) => {
      for (const element of Array.from(root.querySelectorAll('*'))) {
        if (element.localName.endsWith('-aichat-launcher-view')) {
          names.push(element.localName);
        }
        if (element.shadowRoot) {
          visit(element.shadowRoot);
        }
      }
    };
    visit(document);
    return names;
  });
  expect(found).toEqual([]);
}

export async function waitForChatReady(page: Page, inputTestId: string) {
  await expect(page.getByTestId(inputTestId)).toBeVisible();
}

/**
 * Picks a demo from the reasoning examples' welcome dropdown, which is named
 * by its title. Keep the title in step with the examples' `customSendMessage.ts`.
 */
export async function pickReasoningDemo(page: Page, demo: string) {
  await page
    .getByRole('combobox', { name: 'Pick a reasoning demo', exact: true })
    .click();
  await page.getByRole('option', { name: demo, exact: true }).click();
}
