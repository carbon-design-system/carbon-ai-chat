/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * How wide the messages sit in a chat wider than the messages max width,
 * measured in a real browser. The width comes from the cascade between the
 * chat's styles and each row element's own, which only a real browser
 * computes.
 */

import { act } from '@testing-library/react';
import { page } from 'vitest/browser';

import { MessageResponseTypes, PageObjectId } from '../../../aiChatEntry';
import { contractSetup } from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';

const MAX_WIDTH = 400;
const MAX_WIDTH_TOKEN = '--cds-aichat-messages-max-width';
const REQUEST = 'A request at the end edge';
const REPLY = 'A reply at the start edge';
// The wide layout is applied after the chat measures itself.
const LAYOUT_WAIT = { timeout: 5000 };

type InputHost = (typeof INPUT_HOSTS)[number];

/** Mounts `host` in a wide chat and adds one request and one reply. */
async function mountConversation(host: InputHost, hasContentMaxWidth: boolean) {
  // Set outside the chat, as a host's CSS does. It inherits into the chat.
  document.documentElement.style.setProperty(MAX_WIDTH_TOKEN, `${MAX_WIDTH}px`);
  const { instance } = await mountInputHost(host, {
    layout: { hasContentMaxWidth },
  });
  await act(() => instance.send(REQUEST));
  await act(() =>
    instance.messaging.addMessage({
      id: 'reply',
      output: {
        generic: [{ response_type: MessageResponseTypes.TEXT, text: REPLY }],
      },
    })
  );
  await expect.element(page.getByText(REPLY, { exact: true })).toBeVisible();
}

/**
 * The inline extent the request and the reply cover together. A reply starts
 * at one edge of the message column and a request ends at the other.
 */
function messagesExtent(): number {
  const boxes = [REQUEST, REPLY].map((text) =>
    page.getByText(text, { exact: true }).element().getBoundingClientRect()
  );
  return (
    Math.max(...boxes.map((box) => box.right)) -
    Math.min(...boxes.map((box) => box.left))
  );
}

function chatWidth(): number {
  return page
    .getByTestId(PageObjectId.MAIN_PANEL)
    .element()
    .getBoundingClientRect().width;
}

afterEach(async () => {
  document.documentElement.style.removeProperty(MAX_WIDTH_TOKEN);
  await resetInputHostPage();
});

describe.each(INPUT_HOSTS)('%s messages in a wide chat', (host) => {
  contractSetup();

  it('span more than the max width when layout.hasContentMaxWidth is off', async () => {
    await mountConversation(host, false);
    await expect.poll(messagesExtent, LAYOUT_WAIT).toBeGreaterThan(MAX_WIDTH);
  });

  it('stay inside the max width when layout.hasContentMaxWidth is on', async () => {
    await mountConversation(host, true);
    // The chat is wider than the max width, so the cap is what holds them.
    expect(chatWidth()).toBeGreaterThan(MAX_WIDTH);
    await expect
      .poll(messagesExtent, LAYOUT_WAIT)
      .toBeLessThanOrEqual(MAX_WIDTH);
  });
});
