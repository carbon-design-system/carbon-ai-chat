/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Tests: Carbon AI Chat — User-defined responses.
 *
 * Runs against both the React and Web Components examples.
 *
 * The host renders `user_defined` items through `renderUserDefinedResponse` and
 * tracks `activeResponseId` from `STATE_CHANGE`, so each card says whether it
 * is the latest message. The test sends two requests and checks both cards stay
 * and only the newer one reports itself as latest.
 */

import AxeBuilder from '@axe-core/playwright';
import { PageObjectId } from '@carbon/ai-chat/server';
import { expect, openExample, test, waitForChatReady } from '../helpers';

test.beforeEach(async ({ page }) => {
  await openExample(page);
  await waitForChatReady(page, PageObjectId.INPUT);
});

test('mounts with a usable chat surface', async ({ page }) => {
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeEditable();
});

test('retains both custom cards and marks only the newest active', async ({
  page,
}) => {
  const cards = page.locator('.external');
  await page.getByTestId(PageObjectId.INPUT).fill('user_defined');
  await page.getByRole('button', { name: /send/i }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('Is this the most recent message? Yes');
  await page.getByTestId(PageObjectId.INPUT).fill('user_defined');
  await page.getByRole('button', { name: /send/i }).click();
  // An array asserts the cards in DOM order: the older card goes inactive.
  await expect(cards).toContainText([
    'Is this the most recent message? Nope',
    'Is this the most recent message? Yes',
  ]);
});

// The card sits in the chat element's light DOM and shows through slots.
// The scan covers the card only: the chat's own chrome is out of scope here.
// The web-components example renders the chat inside `my-app`'s shadow root.
test('has no WCAG 2.1 AA violations in a shown custom card', async ({
  page,
}) => {
  await page.getByTestId(PageObjectId.INPUT).fill('user_defined');
  await page.getByRole('button', { name: /send/i }).click();
  await expect(page.locator('.external')).toHaveCount(1);
  const card = (await page.locator('my-app').count())
    ? { fromShadowDom: ['my-app', '.external'] as [string, string] }
    : '.external';
  const results = await new AxeBuilder({ page })
    .include(card)
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});
