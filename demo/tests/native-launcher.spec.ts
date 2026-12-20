/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

import { PageObjectId } from '@carbon/ai-chat/server';
import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import {
  prepareDemoPage,
  destroyChatSession,
  expectNoCspViolations,
  setupAccessibilityChecker,
  checkAccessibility,
} from './utils';
import type {} from '../types/window';

test.beforeAll(() => {
  setupAccessibilityChecker();
});

test.afterEach(async ({ page }) => {
  await expectNoCspViolations(page);
  await destroyChatSession(page);
});

// Each framework runs in one direction, so a failure names both: the
// combination is in the test title.
const HOSTS = [
  { framework: 'react', direction: 'ltr' },
  { framework: 'web-component', direction: 'rtl' },
] as const;

const MOTIONS = ['reduce', 'no-preference'] as const;

/**
 * Loads the demo with a floating launcher whose greeting expands after a
 * second and whose unread indicator shows, and returns the launcher and its
 * animated container.
 */
async function openLauncherDemo(
  page: Page,
  { framework, direction }: (typeof HOSTS)[number],
  reducedMotion: (typeof MOTIONS)[number]
) {
  await page.emulateMedia({ reducedMotion });
  await prepareDemoPage(page, {
    settings: {
      framework,
      layout: 'float',
      direction,
      writeableElements: 'false',
    },
  });
  await page.waitForFunction(
    () =>
      window.chatInstance?.serviceManager?.store.getState().view
        .initialViewChangeComplete
  );
  await page.evaluate(() =>
    window.setChatConfig({
      openChatByDefault: false,
      launcher: {
        isOn: true,
        showUnreadIndicator: true,
        desktop: {
          isOn: true,
          title: 'Launcher greeting proof',
          timeToExpand: 1000,
        },
      },
      strings: { icon_ariaUnreadMessages: 'Unread {count}' },
    })
  );
  const launcher = page.getByTestId(PageObjectId.LAUNCHER);
  await expect(launcher).toBeVisible();
  return { launcher, container: page.locator('.cds-aichat-launcher') };
}

/** Turns the greeting off and sets an avatar, as a live config update. */
async function applyPlainLauncherConfig(page: Page) {
  await page.evaluate(() =>
    window.setChatConfig({
      launcher: {
        isOn: true,
        showUnreadIndicator: false,
        desktop: {
          isOn: false,
          avatarUrlOverride:
            'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="24" height="24"/%3E',
        },
      },
    })
  );
}

for (const host of HOSTS) {
  const { framework, direction } = host;
  const name = `${framework} (float, ${direction})`;

  for (const reducedMotion of MOTIONS) {
    test(`${name} launcher greeting opens with ${reducedMotion} motion and closes on Enter`, async ({
      page,
    }) => {
      const { launcher, container } = await openLauncherDemo(
        page,
        host,
        reducedMotion
      );
      await expect(launcher).toHaveAttribute('aria-label', /Unread 1/);
      await expect(page.locator('demo-app')).toHaveCount(
        framework === 'react' ? 0 : 1
      );
      await expect(page.locator('html')).toHaveAttribute('dir', direction);
      // The launcher's one RTL path picks the tooltip side.
      await expect(launcher).toHaveJSProperty(
        'tooltipPosition',
        framework === 'react' ? 'left' : 'right'
      );
      if (reducedMotion === 'no-preference') {
        // Suppress completion events to exercise the unchanged 600ms fallback.
        await container.evaluate((node) => {
          for (const type of ['animationend', 'animationcancel']) {
            node.addEventListener(
              type,
              (event) => event.stopPropagation(),
              true
            );
          }
        });
        await expect(container).toHaveClass(/launcher--opening/);
      }
      await expect(container).toHaveClass(/launcher--open(?:\s|$)/);
      await expect(
        page.getByText('Launcher greeting proof', { exact: true })
      ).toBeVisible();
      if (reducedMotion === 'reduce') {
        await checkAccessibility(
          container,
          `Launcher - greeting open (${name})`
        );
      }

      const dismiss = page.getByRole('button', {
        name: 'Dismiss launcher notification',
        exact: true,
      });
      await dismiss.focus();
      await page.keyboard.press('Enter');
      await expect(container).toHaveClass(/launcher--closed/);
      await expect(launcher).toHaveAttribute('aria-label', /Unread 1/);
    });

    test(`${name} launcher opens and closes the chat by keyboard with ${reducedMotion} motion`, async ({
      page,
    }) => {
      const { launcher } = await openLauncherDemo(page, host, reducedMotion);
      await applyPlainLauncherConfig(page);
      await expect(launcher).toHaveAttribute(
        'aria-label',
        'Open the chat window'
      );
      await launcher.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId(PageObjectId.MAIN_PANEL)).toBeVisible();
      const editor = page.getByTestId(PageObjectId.INPUT);
      await expect(editor).toBeFocused();
      await page.getByTestId(PageObjectId.CLOSE_CHAT).click();
      await expect(page.getByTestId(PageObjectId.MAIN_PANEL)).toBeHidden();
      await expect(launcher).toBeVisible();
      // After a close, focus is on the page body. `main` does the same; this
      // pins today's result and sets no focus policy. Returning focus to the
      // launcher is
      // https://github.com/carbon-design-system/carbon-ai-chat/issues/3071.
      await expect(page.locator('body')).toBeFocused();
      await launcher.focus();
      await expect(launcher).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId(PageObjectId.MAIN_PANEL)).toBeVisible();
      // Reopening now moves automatic focus to the editor once the shell is
      // ready. Main asks for that focus on every open, but its request runs
      // before the window renders, so focus stayed on the page body there.
      await expect(editor).toBeFocused();
      await page.evaluate(() => window.chatInstance.requestFocus());
      await expect(editor).toBeFocused();
    });
  }

  test(`${name} launcher takes a live config update`, async ({ page }) => {
    const { launcher } = await openLauncherDemo(page, host, 'reduce');
    await applyPlainLauncherConfig(page);
    await expect(launcher).toHaveAttribute(
      'aria-label',
      'Open the chat window'
    );
    await expect(launcher.locator('img')).toHaveAttribute('alt', '');
  });
}
