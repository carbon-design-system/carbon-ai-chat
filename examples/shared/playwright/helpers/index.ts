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
  },
});

export { expect };

export async function openExample(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
}

const BOOT_TIMEOUT = 30_000;

export async function waitForChatReady(page: Page, inputTestId: string) {
  // Longer than the 5 s default, which suits a page that is already running.
  // Here a cold page still loads, compiles, and boots the whole chat, and all
  // of that slows with the CPU.
  await expect(page.getByTestId(inputTestId)).toBeVisible({
    timeout: BOOT_TIMEOUT,
  });
}

/**
 * Loads the page again under Playwright's fake clock, for a test that skips
 * time. Install the clock no later than the load: its `clearTimeout` can't
 * cancel a real timer, so one a running page already set, such as the chat's
 * startup limit, still fires and logs an error. The test gets extra time for
 * the second load, so call this after `test.setTimeout`.
 */
export async function reloadWithFakeClock(page: Page, inputTestId: string) {
  test.setTimeout(test.info().timeout + BOOT_TIMEOUT);
  await page.clock.install();
  await page.reload();
  await waitForChatReady(page, inputTestId);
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
