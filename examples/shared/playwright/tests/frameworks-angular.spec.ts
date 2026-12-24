/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Tests: Carbon AI Chat — Angular with a prefixed build.
 *
 * Runs against the Web Components Angular example only; React has no Angular
 * host.
 *
 * Covers this example's one concern: the chat runs under the `acme` prefix
 * beside `carbon-components-angular`. Every element the chat renders uses the
 * prefix, no default `cds-*` element is defined, and the Angular
 * `<cds-checkbox>` stays an Angular component that works by keyboard. Also the
 * baseline: it mounts with no console errors, opens from the host's own
 * launcher, and
 * answers one message from the mock backend.
 */

import { PageObjectId } from '@carbon/ai-chat/server';
import { expect, openExample, test, waitForChatReady } from '../helpers';

test.beforeEach(async ({ page }) => {
  await openExample(page);
  await page.getByRole('button', { name: 'Open chat', exact: true }).click();
  await waitForChatReady(page, PageObjectId.INPUT);
});

test('renders every chat element under the acme prefix', async ({ page }) => {
  const tags = await page.evaluate(() => {
    function collect(root: Document | ShadowRoot): Element[] {
      return Array.from(root.querySelectorAll('*')).flatMap((element) => [
        element,
        ...(element.shadowRoot ? collect(element.shadowRoot) : []),
      ]);
    }
    const chat = document.querySelector('acme-aichat');
    if (!chat?.shadowRoot) {
      return [];
    }
    return [
      ...new Set(
        collect(chat.shadowRoot)
          .map((element) => element.localName)
          .filter((tag) => tag.includes('-'))
      ),
    ];
  });
  // Prove the walk reached Carbon's own elements, not only the chat shell.
  expect(tags).toContain('acme-button');
  expect(tags.filter((tag) => !tag.startsWith('acme-'))).toEqual([]);
});

test('defines no default cds-* element', async ({ page }) => {
  const defined = await page.evaluate(() =>
    ['acme-aichat', 'acme-aichat-launcher', 'acme-button'].map(
      (tag) => !!customElements.get(tag)
    )
  );
  // The chat defines the prefixed names, which shows the check can see them.
  expect(defined).toEqual([true, true, true]);
  const clashes = await page.evaluate(() =>
    [
      'cds-aichat',
      'cds-aichat-container',
      'cds-aichat-launcher',
      'cds-checkbox',
      'cds-button',
    ].filter((tag) => !!customElements.get(tag))
  );
  expect(clashes).toEqual([]);
});

test('leaves the Angular checkbox to carbon-components-angular', async ({
  page,
}) => {
  const host = page.locator('main.host cds-checkbox');
  await expect(host).toHaveCount(1);
  expect(await host.evaluate((element) => !!element.shadowRoot)).toBe(false);

  const checkbox = page.getByRole('checkbox', { name: 'Angular checkbox' });
  await expect(checkbox).toBeChecked();
  await checkbox.focus();
  await expect(checkbox).toBeFocused();
  await page.keyboard.press('Space');
  await expect(checkbox).not.toBeChecked();
});

test('answers a message through the prefixed build', async ({ page }) => {
  const panel = page.getByTestId(PageObjectId.MAIN_PANEL);
  await expect(
    panel.getByText('This chat runs under the acme prefix', { exact: false })
  ).toBeVisible();
  const input = page.getByTestId(PageObjectId.INPUT);
  await input.fill('hello from Angular');
  await page.keyboard.press('Enter');
  await expect(
    panel.getByText('You said: hello from Angular', { exact: true })
  ).toBeVisible();
  await expect(input).toHaveValue('');
});

test('hides the launcher while open, and reopens from it after closing', async ({
  page,
}) => {
  const launcher = page.getByRole('button', { name: 'Open chat', exact: true });
  // While the window is open the launcher leaves the accessibility tree.
  await expect(launcher).toBeHidden();

  await page.getByRole('button', { name: /close|minimi/i }).click();
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeHidden();
  await expect(page.locator('acme-aichat')).toHaveClass(
    /cds-aichat-float--close/
  );
  await expect(launcher).toBeVisible();

  await launcher.click();
  await waitForChatReady(page, PageObjectId.INPUT);
});
