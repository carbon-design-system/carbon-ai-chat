/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * Tests: Carbon AI Chat — Human agent, hand-off to a service desk.
 *
 * Runs against both the React and Web Components examples. Each host passes a
 * `serviceDeskFactory` that returns a `MockServiceDesk`, and its mock back end
 * answers "human" with a `CONNECT_TO_HUMAN_AGENT` response.
 *
 * The Web Components host also simulates a login five seconds after mount:
 * the new user data rebuilds the factory, which resets any active agent chat,
 * and the agent then greets the user by name.
 *
 * Checks that the chat mounts, then requests an agent from that card and
 * awaits the mock desk's fixed connect sequence: the agent joins, the card
 * and takeover panel report the connection, and the agent's greeting
 * arrives. Only the mock's file-upload timing is random; these tests do not
 * upload.
 *
 * Each host also saves the chat's state in `sessionStorage` through
 * `persistedState`. After a reload, a live agent chat reconnects, and the desk
 * reads back the conversation ID it saved; a chat the user ended doesn't.
 */

import { PageObjectId } from '@carbon/ai-chat/server';
import type { Page } from '@playwright/test';
import { expect, openExample, test, waitForChatReady } from '../helpers';

// The key each host saves the chat's state under.
const STORAGE_KEY = 'human-agent-example:chat';

test.beforeEach(async ({ page }) => {
  // A controllable clock lets the hand-off test skip past the simulated login.
  await page.clock.install();
  await openExample(page);
  await waitForChatReady(page, PageObjectId.INPUT);
});

test('mounts with a usable prompt', async ({ page }) => {
  await expect(page.getByTestId(PageObjectId.CHAT_WIDGET)).toBeVisible();
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeEditable();
});

/** Requests an agent and waits for the mock desk's greeting. */
async function connectToAgent(page: Page, target: string) {
  const greeting = target.startsWith('web-components-')
    ? "Hi Bob, I'm Shepard!"
    : "Hi, I'm Shepard!";
  // Fire the Web Components host's login timer now, so the factory rebuild
  // it triggers cannot end the chat mid-test. The React host has no timer.
  await page.clock.fastForward(5_000);
  const panel = page.getByTestId(PageObjectId.MAIN_PANEL);
  await page.getByTestId(PageObjectId.INPUT).fill('human');
  await page.getByRole('button', { name: /send/i }).click();
  const connect = panel.getByRole('button', {
    name: 'Connect to agent',
    exact: true,
  });
  await expect(connect).toBeEnabled();
  await connect.click();
  await expect(
    panel.getByRole('button', { name: 'Connecting...', exact: true })
  ).toBeDisabled();
  await expect(
    panel.getByText('Shepard connected.', { exact: true })
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    panel.getByRole('button', { name: 'Connected', exact: true })
  ).toBeDisabled();
  await expect(
    panel.getByRole('button', { name: 'Disconnect', exact: true })
  ).toBeVisible();
  await expect(panel.getByText(greeting)).toBeVisible({
    timeout: 15_000,
  });
}

/** The conversation ID the mock desk saved with the chat's state. */
function savedConversationID(page: Page) {
  return page.evaluate(
    (key) =>
      JSON.parse(window.sessionStorage.getItem(key) ?? 'null')?.state
        ?.humanAgentState?.serviceDeskState?.conversationID,
    STORAGE_KEY
  );
}

test('hands the conversation to a human agent', async ({ page, target }) => {
  // The mock desk joins after about four seconds of fixed delays and greets
  // two seconds later.
  test.setTimeout(30_000);
  await connectToAgent(page, target);
});

test('reconnects a live agent chat after a reload', async ({
  page,
  target,
}) => {
  test.setTimeout(45_000);
  await connectToAgent(page, target);
  await expect.poll(() => savedConversationID(page)).toBeTruthy();
  const conversationID = await savedConversationID(page);

  await page.reload();
  // Fire the login timer again, as it restarts with the page.
  await page.clock.fastForward(5_000);
  const panel = page.getByTestId(PageObjectId.MAIN_PANEL);
  // The desk got its own saved state back and rejoined the same conversation.
  await expect(
    panel.getByText(`Reconnected to conversation ${conversationID}.`, {
      exact: true,
    })
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    panel.getByRole('button', { name: 'Disconnect', exact: true })
  ).toBeVisible();

  // The reconnected desk still takes messages and answers them.
  const input = page.getByTestId(PageObjectId.INPUT);
  await input.click();
  await page.keyboard.type('text');
  await page.keyboard.press('Enter');
  await page.clock.fastForward(5_000);
  await expect(
    panel.getByText(
      "Carbon is awesome! I don't know how anyone can live without it."
    )
  ).toBeVisible({ timeout: 15_000 });
});

test('reconnects to the agent the user was transferred to', async ({
  page,
  target,
}) => {
  test.setTimeout(60_000);
  await connectToAgent(page, target);
  const panel = page.getByTestId(PageObjectId.MAIN_PANEL);
  const input = page.getByTestId(PageObjectId.INPUT);
  await input.click();
  await page.keyboard.type('someone else');
  await page.keyboard.press('Enter');
  await expect
    .poll(
      () =>
        page.evaluate(
          (key) =>
            JSON.parse(window.sessionStorage.getItem(key) ?? 'null')?.state
              ?.humanAgentState?.serviceDeskState?.agentID,
          STORAGE_KEY
        ),
      { timeout: 20_000 }
    )
    .toBe('GarrusVakarian-id');

  await page.reload();
  await page.clock.fastForward(5_000);
  await expect(panel.getByText(/^Reconnected to conversation/)).toBeVisible({
    timeout: 15_000,
  });
  // The reconnect message comes from Garrus, not the agent who answered first.
  await expect(panel.getByText(/Garrus/).first()).toBeVisible();
  await expect(panel.getByText(/Shepard/)).toHaveCount(0);
});

test("doesn't reconnect after the user ends the agent chat", async ({
  page,
  target,
}) => {
  test.setTimeout(45_000);
  await connectToAgent(page, target);
  const panel = page.getByTestId(PageObjectId.MAIN_PANEL);
  await panel.getByRole('button', { name: 'Disconnect', exact: true }).click();
  const confirm = page.getByRole('dialog', {
    name: 'Disconnect from live agent?',
  });
  await expect(confirm).toBeVisible();
  // The dialog's buttons are slotted into it, so the dialog can't scope them,
  // and the banner has a "Disconnect" button too. The dialog opens with focus
  // on "Go back"; Tab moves to its "Disconnect".
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(confirm).toBeHidden();
  // The host saved the ended chat, so the next load has nothing to rejoin.
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          JSON.parse(window.sessionStorage.getItem(key) ?? 'null')?.state
            ?.humanAgentState?.isConnected,
        STORAGE_KEY
      )
    )
    .toBe(false);

  await page.reload();
  await waitForChatReady(page, PageObjectId.INPUT);
  // Run past the desk's reconnect delay and the host's login timer.
  await page.clock.fastForward(5_000);
  await expect(page.getByTestId(PageObjectId.INPUT)).toBeEditable();
  await expect(panel.getByText(/^Reconnected to conversation/)).toHaveCount(0);
  await expect(
    panel.getByRole('button', { name: 'Disconnect', exact: true })
  ).toHaveCount(0);
});
