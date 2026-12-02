/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Tests: Carbon AI Chat — Theming / Dark theme, detailed behavior.
 *
 * Runs against both the React and Web Components examples. Each project
 * checks the same behavior through its own host application.
 *
 * Covers this example's one concern — a page with no Carbon CSS themes the
 * chat dark by writing Carbon's g100 tokens on `:root` — plus the baseline:
 * it mounts with no console errors and completes one message round-trip.
 * The tests read the tokens at the root, the colors the chat and the host
 * header paint from them, and the text contrast of a reply.
 *
 * Whether the chat picked its dark illustrations is checked by eye: no
 * public selector exposes which mode it chose.
 */

import AxeBuilder from '@axe-core/playwright';
import { PageObjectId } from '@carbon/ai-chat/server';
import type { Page } from '@playwright/test';
import { expect, openExample, test, waitForChatReady } from '../helpers';

// g100 values, as computed colors.
const BACKGROUND = 'rgb(22, 22, 22)';
const CHAT_SHELL_BACKGROUND = 'rgb(38, 38, 38)';
const TEXT_PRIMARY = 'rgb(244, 244, 244)';
const BORDER = 'rgb(111, 111, 111)';

test.beforeEach(async ({ page }) => {
  await openExample(page);
  await waitForChatReady(page, PageObjectId.INPUT);
});

// Resolves a root token through a probe element, so a minified `#fff`
// reads the same as `#ffffff`.
function rootToken(page: Page, name: string) {
  return page.evaluate((token) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${token})`;
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);
}

test('emits the dark theme at the root', async ({ page }) => {
  expect(await rootToken(page, '--cds-background')).toBe(BACKGROUND);
  expect(await rootToken(page, '--cds-text-primary')).toBe(TEXT_PRIMARY);
});

test('writes the button, notification, and tag tokens for dark', async ({
  page,
}) => {
  // Each value differs from the white theme, so a group left unregistered
  // falls back to white and fails here.
  expect(await rootToken(page, '--cds-button-tertiary')).toBe(
    'rgb(255, 255, 255)'
  );
  expect(await rootToken(page, '--cds-notification-background-info')).toBe(
    'rgb(38, 38, 38)'
  );
  expect(await rootToken(page, '--cds-tag-background-blue')).toBe(
    'rgb(0, 67, 206)'
  );
});

test('renders a dark chat', async ({ page }) => {
  // The shell inside the chat widget paints `chat-shell-background`.
  const shell = page.getByTestId(PageObjectId.CHAT_WIDGET).locator('.shell');
  await expect(shell).toHaveCSS('background-color', CHAT_SHELL_BACKGROUND);
  await expect(page.getByTestId(PageObjectId.INPUT)).toHaveCSS(
    'color',
    TEXT_PRIMARY
  );
});

test('host chrome uses the same tokens', async ({ page }) => {
  await expect(page.locator('body')).toHaveCSS('background-color', BACKGROUND);
  await expect(page.locator('body')).toHaveCSS('color', TEXT_PRIMARY);

  // The host header and the chat's header paint the same tokens. The chat
  // header has no role or test id, so its classes select it: the container
  // paints the fill, and the shell's header slot draws the bottom border.
  const hostHeader = page.getByRole('banner');
  const chatHeader = page.locator('.cds-aichat--header__container');
  const chatHeaderSlot = page.locator('.header.has-content');
  await expect(chatHeader).toHaveCSS('background-color', CHAT_SHELL_BACKGROUND);
  await expect(hostHeader).toHaveCSS('background-color', CHAT_SHELL_BACKGROUND);
  await expect(hostHeader).toHaveCSS('color', TEXT_PRIMARY);
  await expect(chatHeaderSlot).toHaveCSS('border-bottom-color', BORDER);
  await expect(hostHeader).toHaveCSS('border-bottom-color', BORDER);
  await expect(
    hostHeader.getByRole('heading', { name: 'Dark theme host page' })
  ).toBeVisible();
});

test('completes one message round-trip in readable contrast', async ({
  page,
}) => {
  await page.getByTestId(PageObjectId.INPUT).fill('text');
  await page.getByRole('button', { name: /send/i }).click();
  const panel = page.getByTestId(PageObjectId.MAIN_PANEL);
  const reply = panel.getByText(
    'Lorem ipsum odor amet, consectetuer adipiscing elit.',
    { exact: false }
  );
  await expect(reply).toBeVisible();
  await expect(reply).toHaveCSS('color', TEXT_PRIMARY);

  // Theming changes colors, so the scan checks contrast only, across the
  // host page and the chat. A rule outside color would test the chat, not
  // this example.
  const results = await new AxeBuilder({ page })
    .withRules(['color-contrast'])
    .analyze();
  expect(results.violations).toEqual([]);
});
