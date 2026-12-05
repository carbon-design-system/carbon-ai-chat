/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Tests: Carbon AI Chat — Persisted state, the chat's state across a reload.
 *
 * Runs against both the React and Web Components examples. Each host saves
 * what `persistedState.onStateChange` reports in `sessionStorage`, tagged with
 * `VERSION`, and passes it back as `persistedState.initialState` when the chat
 * mounts.
 *
 * Checks that an accepted disclaimer survives a reload, by mouse and by
 * keyboard, that a value another release saved is dropped, so the disclaimer
 * asks again, and that the stored value is tagged with `VERSION`.
 */

import { PageObjectId, VERSION } from '@carbon/ai-chat/server';
import type { Page } from '@playwright/test';
import { expect, openExample, test } from '../helpers';

// The key each host saves the chat's state under.
const STORAGE_KEY = 'persisted-state-example:chat';

// The welcome the mock back end sends once the chat is ready.
const WELCOME =
  'Reload the page. The disclaimer stays accepted, because the page saved the chat state and passed it back.';

function readSaved(page: Page) {
  return page.evaluate(
    (key) => JSON.parse(window.sessionStorage.getItem(key) ?? 'null'),
    STORAGE_KEY
  );
}

/** Accepts the disclaimer once it can be accepted, and waits for the save. */
async function acceptDisclaimer(page: Page) {
  // The inner button enables once the disclaimer has been read.
  const accept = page.getByRole('button', { name: 'I accept', exact: true });
  await expect(accept).toBeEnabled();
  await accept.click();
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeHidden();
  await expect
    .poll(async () =>
      Object.values((await readSaved(page))?.state?.disclaimersAccepted ?? {})
    )
    .toEqual([true]);
}

/** Reloads, and waits until the chat has sent its welcome. */
async function reloadChat(page: Page) {
  await page.reload();
  await expect(
    page.getByTestId(PageObjectId.MAIN_PANEL).getByText(WELCOME)
  ).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await openExample(page);
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeVisible();
});

test('asks for the disclaimer on a first visit', async ({ page }) => {
  await expect(
    page.getByTestId(PageObjectId.DISCLAIMER_ACCEPT_BUTTON)
  ).toBeEnabled();
  // The host saves what the chat reports, tagged with the running release.
  await expect
    .poll(() => readSaved(page))
    .toMatchObject({
      version: VERSION,
      state: { disclaimersAccepted: {} },
    });
});

test('keeps the accepted disclaimer after a reload', async ({ page }) => {
  await acceptDisclaimer(page);
  expect(await readSaved(page)).toMatchObject({ version: VERSION });

  await reloadChat(page);
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeHidden();
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeEditable();
});

test('accepts the disclaimer by keyboard and keeps it after a reload', async ({
  page,
}) => {
  const accept = page.getByRole('button', { name: 'I accept', exact: true });
  await expect(accept).toBeEnabled();
  await accept.focus();
  await expect(accept).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeHidden();
  await expect
    .poll(async () =>
      Object.values((await readSaved(page))?.state?.disclaimersAccepted ?? {})
    )
    .toEqual([true]);

  await reloadChat(page);
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeHidden();
});

test('drops a value saved by another version', async ({ page }) => {
  await acceptDisclaimer(page);

  // Keep the accepted disclaimer, but mark the value as another release's.
  await page.evaluate((key) => {
    const saved = JSON.parse(window.sessionStorage.getItem(key) as string);
    window.sessionStorage.setItem(
      key,
      JSON.stringify({ ...saved, version: '0.0.0' })
    );
  }, STORAGE_KEY);

  await page.reload();
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeVisible();
  // The host removed the stale value instead of booting from it.
  await expect
    .poll(async () => (await readSaved(page))?.version ?? null)
    .not.toBe('0.0.0');
});
