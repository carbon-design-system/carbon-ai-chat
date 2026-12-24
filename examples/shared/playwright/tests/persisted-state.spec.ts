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
 * mounts. It also saves the transcript and returns it from
 * `messaging.customLoadHistory`.
 *
 * Checks that an accepted disclaimer survives a reload, by mouse and by
 * keyboard, and so does a window the user closed. After the user leaves the
 * home screen, a reload brings the conversation back and the home screen stays
 * closed.
 * A value another release saved, even one that differs only by its prerelease,
 * is dropped, so the disclaimer asks again. The stored value is tagged with
 * `VERSION`. In the Web Components host, the same state comes back when the
 * element mounts again without a reload.
 */

import { PageObjectId, VERSION } from '@carbon/ai-chat/server';
import type { Page } from '@playwright/test';
import { expect, openExample, test } from '../helpers';

// The key each host saves the chat's state under.
const STORAGE_KEY = 'persisted-state-example:chat';

// The reply to the home screen's starter, which the transcript brings back.
const STARTER_REPLY = 'You said: Start chatting';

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

/** Leaves the home screen for the conversation, and waits for the save. */
async function leaveHomeScreen(page: Page) {
  await page
    .getByTestId(PageObjectId.HOME_SCREEN_PANEL)
    .getByRole('button', { name: 'Start chatting', exact: true })
    .click();
  await expect(page.getByTestId(PageObjectId.HOME_SCREEN_PANEL)).toBeHidden();
  await expect
    .poll(
      async () =>
        (await readSaved(page))?.state?.homeScreenState?.isHomeScreenOpen
    )
    .toBe(false);
  // The starter sent a message, so the chat no longer uses its home screen version.
  await expect
    .poll(async () => (await readSaved(page))?.state?.hasSentNonWelcomeMessage)
    .toBe(true);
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

  await page.reload();
  await expect(page.getByTestId(PageObjectId.HOME_SCREEN_PANEL)).toBeVisible();
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeHidden();
});

test('stays in the conversation after a reload', async ({ page }) => {
  await acceptDisclaimer(page);
  await leaveHomeScreen(page);
  await expect(page.getByText(STARTER_REPLY, { exact: true })).toBeVisible();

  await page.reload();
  // The transcript comes back, so the chat stays in the conversation.
  await expect(page.getByText(STARTER_REPLY, { exact: true })).toBeVisible();
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeVisible();
  await expect(page.getByTestId(PageObjectId.HOME_SCREEN_PANEL)).toBeHidden();
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeHidden();
  expect((await readSaved(page))?.state?.hasSentNonWelcomeMessage).toBe(true);
});

test('keeps a closed window closed after a reload', async ({ page }) => {
  await acceptDisclaimer(page);
  await leaveHomeScreen(page);
  await page
    .getByRole('button', { name: 'Close the chat window', exact: true })
    .click();
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeHidden();
  await expect
    .poll(async () => (await readSaved(page))?.state?.viewState?.mainWindow)
    .toBe(false);

  await page.reload();
  await expect(page.getByTestId(PageObjectId.LAUNCHER)).toBeVisible();
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeHidden();
});

test('reads the saved state again when the element mounts again', async ({
  page,
  target,
}) => {
  test.skip(
    !target.startsWith('web-components-'),
    'The React host has no element to remove and add back.'
  );
  await acceptDisclaimer(page);
  await leaveHomeScreen(page);

  await page.evaluate(async () => {
    const app = document.querySelector('my-app') as HTMLElement;
    const parent = app.parentNode as ParentNode;
    app.remove();
    // Past the task a move takes, so the chat shuts down.
    await new Promise((resolve) => setTimeout(resolve, 100));
    parent.append(app);
  });
  await expect(page.getByText(STARTER_REPLY, { exact: true })).toBeVisible();
  await expect(page.getByTestId(PageObjectId.HOME_SCREEN_PANEL)).toBeHidden();
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeHidden();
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

  await page.reload();
  await expect(page.getByTestId(PageObjectId.HOME_SCREEN_PANEL)).toBeVisible();
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeHidden();
});

test('drops a value saved by another version', async ({ page }) => {
  await acceptDisclaimer(page);

  // Keep the accepted disclaimer, but mark the value as another release's. It
  // differs only by its prerelease, which the comparison has to include.
  const otherVersion = `${VERSION}-other.0`;
  await page.evaluate(
    ([key, version]) => {
      const saved = JSON.parse(window.sessionStorage.getItem(key) as string);
      window.sessionStorage.setItem(key, JSON.stringify({ ...saved, version }));
    },
    [STORAGE_KEY, otherVersion]
  );

  await page.reload();
  await expect(page.getByTestId(PageObjectId.DISCLAIMER_PANEL)).toBeVisible();
  // The host dropped the stale value instead of booting from it, then saved under this release.
  await expect
    .poll(async () => (await readSaved(page))?.version ?? null)
    .toBe(VERSION);
});
