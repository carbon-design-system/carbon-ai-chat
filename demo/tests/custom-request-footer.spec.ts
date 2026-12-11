/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

/**
 * The footer slot below a user message, end to end. This is where the rendering proofs for the slot and the
 * web-component callback land: neither has a unit-test harness, and jsdom cannot compute the `::slotted` styles the
 * spacing depends on.
 */

import { PageObjectId } from '@carbon/ai-chat/server';
import { test, expect } from './fixtures';

import {
  destroyChatSession,
  openChatViaLauncher,
  openChatWindow,
  prepareDemoPage,
  sendChatMessage,
  waitForChatReady,
} from './utils';

// The host element the callback's content lands in. Scoped to `div` on purpose:
// the web-component container also emits a passthrough `<slot slot="...">` for
// each name, so an unscoped attribute selector counts every footer twice.
const REQUEST_FOOTER_SLOT = 'div[slot^="request-footer-"]';

// The chat's own forwarding slot, rendered for every user message with a bubble.
const REQUEST_FOOTER_FORWARDING_SLOT = '.cds-aichat--request-footer-slot';

// A footer the demo filled with its green box. React renders the box as a div in
// the portal; the web-component demo renders a custom element whose content
// lives in its own shadow root, so neither the class nor the tag finds both.
const FILLED_REQUEST_FOOTER =
  `${REQUEST_FOOTER_SLOT} .writeable-element-external, ` +
  `${REQUEST_FOOTER_SLOT} writeable-element-example`;

// The same green box in a reply's footer. The demo names those slots
// `footer-<message id>-<item index>`.
const MESSAGE_FOOTER_SLOT = 'div[slot^="footer-"]';
const FILLED_MESSAGE_FOOTER =
  `${MESSAGE_FOOTER_SLOT} .writeable-element-external, ` +
  `${MESSAGE_FOOTER_SLOT} writeable-element-example`;

// Both footers follow the demo's slot-visibility toggle, which defaults to off.
const SHOW_SLOTS = { writeableElements: 'true' };

test.beforeEach(async ({ page }) => {
  await prepareDemoPage(page, { settings: SHOW_SLOTS });
  await waitForChatReady(page);
  await openChatWindow(page);
});

test.afterEach(async ({ page }) => {
  await destroyChatSession(page);
});

test('both footers render in one conversation', async ({ page }) => {
  // With the slots shown the demo attaches a `custom_footer_slot` to every
  // reply, so any message carries footers in both directions at once.
  await sendChatMessage(page, 'any message');

  // The host's green box, portaled into the outbound slot.
  await expect(page.locator(FILLED_REQUEST_FOOTER).first()).toBeVisible({
    timeout: 10000,
  });

  // And it is inside the slot the chat minted, not loose in the page.
  await expect(page.locator(REQUEST_FOOTER_SLOT).first()).toBeAttached();

  // The reply's footer, filled with the same green box.
  await expect(page.locator(FILLED_MESSAGE_FOOTER).first()).toBeVisible({
    timeout: 10000,
  });
});

test('a request footer renders for each user message', async ({ page }) => {
  await sendChatMessage(page, 'first message');
  await sendChatMessage(page, 'second message');

  // One wrapper per user message, and each carries its own slot name.
  const filled = page.locator(REQUEST_FOOTER_SLOT);
  await expect(filled).toHaveCount(2, { timeout: 10000 });

  const slotNames = await filled.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute('slot'))
  );
  expect(new Set(slotNames).size).toBe(slotNames.length);
});

test('an unfilled footer slot costs the message no height', async ({
  page,
}) => {
  await sendChatMessage(page, 'measure me');

  const forwardingSlot = page.locator(REQUEST_FOOTER_FORWARDING_SLOT).first();
  await expect(forwardingSlot).toBeAttached();

  // Measure the whole message row, not the slot alone: spacing outside the
  // slot's own bounding box would still push the next message down.
  const message = page.locator('.cds-aichat--message--request').first();
  const filled = await message.evaluate(
    (node) => node.getBoundingClientRect().height
  );

  // Emptying the slot must return the message to its unfooted height.
  await page.evaluate((selector) => {
    document
      .querySelectorAll(selector)
      .forEach((node) => node.parentElement?.removeChild(node));
  }, '[slot^="request-footer-"]');

  const emptied = await message.evaluate(
    (node) => node.getBoundingClientRect().height
  );

  // The slot stays in the DOM, empty and zero height.
  await expect(forwardingSlot).toBeAttached();
  expect(emptied).toBeLessThan(filled);
  await expect
    .poll(async () =>
      forwardingSlot.evaluate((node) => node.getBoundingClientRect().height)
    )
    .toBe(0);
});

test('the footer sits as far below the bubble as a reply footer', async ({
  page,
}) => {
  await sendChatMessage(page, 'mind the gap');

  const footer = page.locator(REQUEST_FOOTER_SLOT).last();
  await expect(footer).toBeVisible({ timeout: 10000 });

  // The demo page loads Carbon's global reset, which zeroes the margin on every
  // div. The host's footer is one, so this fails if the reset wins.
  const bubbleBottom = await page
    .locator('.cds-aichat--sent--bubble')
    .last()
    .evaluate((node) => node.getBoundingClientRect().bottom);
  const footerTop = await footer.evaluate(
    (node) => node.getBoundingClientRect().top
  );

  const replyShell = page
    .locator('cds-aichat-message-item-shell[row-type="response"]')
    .last();
  const replySpacing = await replyShell.evaluate((node) => {
    const footerEl = node.shadowRoot?.querySelector(
      '.cds-aichat-message-item-shell__footer'
    );
    return footerEl
      ? parseFloat(getComputedStyle(footerEl).marginBlockStart)
      : 8;
  });

  expect(replySpacing).toBeGreaterThan(0);
  expect(Math.round(footerTop - bubbleBottom)).toBe(replySpacing);
});

test('slot visibility off fills no footer', async ({ page }) => {
  // The demo's default. Re-navigating replaces the beforeEach page, which loaded
  // with the slots shown.
  await prepareDemoPage(page);
  await waitForChatReady(page);
  await openChatWindow(page);

  await sendChatMessage(page, 'no box please');

  // The chat still renders its forwarding slot for the message; the demo just
  // hands it nothing, so no host element is created.
  await expect(page.locator(REQUEST_FOOTER_FORWARDING_SLOT)).toHaveCount(1, {
    timeout: 10000,
  });
  await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(0);

  // Replies get no footer slot at all: the demo only attaches one with the
  // slots shown.
  await expect(
    page.locator('.cds-aichat--message-custom-footer-slot')
  ).toHaveCount(0);
});

test('requests with no bubble content render no footer', async ({ page }) => {
  // The forwarding slot follows the bubble: a request the chat renders no bubble
  // for gets no footer either. Driven through `send` so it takes the real
  // outbound path — the one place the footer event fires.
  await page.evaluate(async () => {
    await window.chatInstance?.messaging.send({
      input: { message_type: 'text', text: '' },
    } as never);
  });

  await expect(page.locator(REQUEST_FOOTER_FORWARDING_SLOT)).toHaveCount(0, {
    timeout: 10000,
  });

  // A message that does render a bubble gets one, so the absence above is the
  // gate working rather than the feature being off.
  await sendChatMessage(page, 'a message with text');
  await expect(page.locator(REQUEST_FOOTER_FORWARDING_SLOT)).toHaveCount(1, {
    timeout: 10000,
  });
});

test('restart removes callback-created wrappers', async ({ page }) => {
  await sendChatMessage(page, 'before restart');
  await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(1, {
    timeout: 10000,
  });

  await page.evaluate(async () => {
    await window.chatInstance?.messaging.restartConversation();
  });

  // No orphaned light-DOM children survive the restart.
  await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(0, {
    timeout: 10000,
  });
});

// The web-component container renders footers on its own path — it appends the
// callback's element to its light DOM rather than portaling React into a slot.
// Step 3's proofs land here; nothing else in the repo exercises that code.
test.describe('web component', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(
      `/?settings=${encodeURIComponent(
        JSON.stringify({
          framework: 'web-component',
          layout: 'float',
          ...SHOW_SLOTS,
        })
      )}`
    );
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => Boolean(window.chatInstance), {
      timeout: 15000,
    });

    // The float layout starts closed. Use the tolerant helper: the outer setup
    // may already have opened the chat, in which case there is no launcher to
    // click.
    await openChatViaLauncher(page);
    await openChatWindow(page);
    await expect(page.getByTestId(PageObjectId.MAIN_PANEL)).toBeVisible({
      timeout: 15000,
    });
  });

  test('renders a footer for each user message', async ({ page }) => {
    await sendChatMessage(page, 'first message');
    await sendChatMessage(page, 'second message');

    await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(2, {
      timeout: 10000,
    });
    await expect(page.locator(FILLED_REQUEST_FOOTER).first()).toBeVisible();
  });

  test('restart removes the wrappers it created', async ({ page }) => {
    await sendChatMessage(page, 'before restart');
    await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(1, {
      timeout: 10000,
    });

    await page.evaluate(async () => {
      await window.chatInstance?.messaging.restartConversation();
    });

    await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(0, {
      timeout: 10000,
    });
  });
});

const insertHistory = async (page: import('@playwright/test').Page) => {
  await page.evaluate(async () => {
    const now = new Date().toISOString();
    await window.chatInstance?.messaging.insertHistory([
      {
        message: {
          id: 'history-request-1',
          input: { message_type: 'text', text: 'a restored question' },
        },
        time: now,
      },
      {
        message: {
          id: 'history-response-1',
          output: {
            generic: [
              {
                response_type: 'text',
                text: 'a restored answer',
                message_item_options: {
                  custom_footer_slot: {
                    is_on: true,
                    slot_name: 'history-footer-1',
                    additional_data: { allow_copy: true },
                  },
                },
              },
            ],
          },
        },
        time: now,
      },
    ] as never);
  });
};

/**
 * The three restore assertions, run once per framework. React portals its content into the slot; the web-component
 * container appends the callback's element to its own light DOM instead, so the replay has to be proven on both.
 */
const restoreCases = () => {
  test('renders a footer on a restored user message', async ({ page }) => {
    await insertHistory(page);

    await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(1, {
      timeout: 10000,
    });
    await expect(page.locator(FILLED_REQUEST_FOOTER).first()).toBeVisible();
  });

  test('renders a footer on a restored assistant message', async ({ page }) => {
    await insertHistory(page);

    const host = page.locator('div[slot="history-footer-1"]').first();
    await expect(host).toBeAttached({ timeout: 10000 });

    // Assert a child element rather than text: the web-component demo fills the
    // slot with a custom element whose content lives in its own shadow root, so
    // the host's light-DOM text is empty on that path even when it is filled.
    await expect
      .poll(async () => host.evaluate((node) => node.children.length), {
        timeout: 10000,
      })
      .toBeGreaterThan(0);
  });

  test('restored and live messages both get footers', async ({ page }) => {
    await insertHistory(page);
    await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(1, {
      timeout: 10000,
    });

    await sendChatMessage(page, 'a live question');

    await expect(page.locator(REQUEST_FOOTER_SLOT)).toHaveCount(2, {
      timeout: 10000,
    });
  });
};

test.describe('history', () => {
  restoreCases();
});

// Same restore assertions against the web-component container, which fills the
// slot on its own path rather than through a React portal.
test.describe('history (web component)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(
      `/?settings=${encodeURIComponent(
        JSON.stringify({
          framework: 'web-component',
          layout: 'float',
          ...SHOW_SLOTS,
        })
      )}`
    );
    await page.waitForLoadState('domcontentloaded');
    await page.waitForFunction(() => Boolean(window.chatInstance), {
      timeout: 15000,
    });
    await openChatViaLauncher(page);
    await openChatWindow(page);
    await expect(page.getByTestId(PageObjectId.MAIN_PANEL)).toBeVisible({
      timeout: 15000,
    });
  });

  restoreCases();
});
