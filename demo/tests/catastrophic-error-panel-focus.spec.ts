/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

import { PageObjectId, ViewType } from '@carbon/ai-chat/server';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import { destroyChatSession } from './utils';

// Import types for window globals used in evaluated browser context.
import type {} from '../types/window';

const FLOAT_SETTINGS = '/?settings=%7B%22layout%22%3A%22float%22%7D';

test.afterEach(async ({ page }) => {
  await destroyChatSession(page);
});

/**
 * Whether the focused element, followed through open shadow roots, sits inside the error panel's Retry button.
 */
const isFocusOnRetry = (page: Page) =>
  page.evaluate(() => {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    let node: Node | null = active;
    while (node) {
      if (
        node instanceof Element &&
        node.classList.contains(
          'cds-aichat--catastrophic-error__restart-button'
        )
      ) {
        return true;
      }
      node =
        node.parentNode instanceof ShadowRoot
          ? node.parentNode.host
          : node.parentNode;
    }
    return false;
  });

test('opening the chat from the launcher moves focus to the error panel opened while the chat was closed', async ({
  page,
}) => {
  await page.goto(FLOAT_SETTINGS);
  await page.waitForFunction(() => Boolean(window.chatInstance), {
    timeout: 10000,
  });
  const launcher = page.getByTestId(PageObjectId.LAUNCHER);
  await expect(launcher).toBeVisible({ timeout: 15000 });
  expect(
    await page.evaluate(
      () => window.chatInstance.getState().viewState.mainWindow
    )
  ).toBe(false);

  await page.evaluate(() =>
    window.chatInstance.updateCatastrophicErrorPanel({ isOpen: true })
  );

  await launcher.click();
  await page.waitForFunction(
    (mainWindow) => window.chatInstance.getState().viewState[mainWindow],
    ViewType.MAIN_WINDOW
  );
  await expect(page.getByTestId(PageObjectId.CATASTROPHIC_PANEL)).toBeVisible();

  await expect.poll(() => isFocusOnRetry(page)).toBe(true);
});

test('reopening the chat from the launcher moves focus to the error panel opened while the chat was closed, with auto focus off', async ({
  page,
}) => {
  await page.goto(
    `${FLOAT_SETTINGS}&config=${encodeURIComponent(
      JSON.stringify({ shouldTakeFocusIfOpensAutomatically: false })
    )}`
  );
  await page.waitForFunction(() => Boolean(window.chatInstance), {
    timeout: 10000,
  });
  const launcher = page.getByTestId(PageObjectId.LAUNCHER);
  await expect(launcher).toBeVisible({ timeout: 15000 });
  await launcher.click();
  await page.waitForFunction(
    (mainWindow) => window.chatInstance.getState().viewState[mainWindow],
    ViewType.MAIN_WINDOW
  );
  await page.evaluate(
    (launcherView) => window.chatInstance.changeView(launcherView),
    ViewType.LAUNCHER
  );
  await expect(launcher).toBeVisible();
  // Reopening during the close animation finds the window still shown, so wait until it hides.
  await expect(page.getByTestId(PageObjectId.CHAT_WIDGET)).toBeHidden();

  // Wait until the hidden panel finishes opening, as it does when the user takes a moment before reopening.
  await page.evaluate(
    (panelTestId) =>
      new Promise<void>((resolve) => {
        const onOpenEnd = (event: Event) => {
          const fromErrorPanel = event
            .composedPath()
            .some(
              (node) =>
                node instanceof HTMLElement &&
                node.dataset.testid === panelTestId
            );
          if (fromErrorPanel) {
            window.removeEventListener('openend', onOpenEnd);
            resolve();
          }
        };
        window.addEventListener('openend', onOpenEnd);
        window.chatInstance.updateCatastrophicErrorPanel({ isOpen: true });
      }),
    PageObjectId.CATASTROPHIC_PANEL
  );

  await launcher.click();
  await page.waitForFunction(
    (mainWindow) => window.chatInstance.getState().viewState[mainWindow],
    ViewType.MAIN_WINDOW
  );
  await expect(page.getByTestId(PageObjectId.CATASTROPHIC_PANEL)).toBeVisible();

  await expect.poll(() => isFocusOnRetry(page)).toBe(true);
});
