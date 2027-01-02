/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Where a full-width reply starts, measured in a real browser. A conversational
 * search reply is full width: its row has no inset in a narrow chat, so its
 * answer lines up with a text reply. The inset comes from the cascade between
 * the chat's styles and each row element's own, which only a real browser
 * computes.
 */

import { act } from '@testing-library/react';
import { page } from 'vitest/browser';

import {
  MessageResponseTypes,
  PageObjectId,
  PanelType,
} from '../../../aiChatEntry';
import { contractSetup } from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';

const TEXT_REPLY = 'A text reply';
const SEARCH_ANSWER = 'A conversational search answer';
// The host is the page width less 352px (see `mountInputHost`).
const NARROW_PAGE_WIDTH = 640; // a 288px chat
const STANDARD_PAGE_WIDTH = 760; // a 408px chat
// Each layout's inset of a reply from the chat's start edge.
const NARROW_INSET = 16;
const STANDARD_INSET = 48;
// A 1008px chat, with room for the workspace panel beside the messages.
const WORKSPACE_PAGE_WIDTH = 1360;
// The chat applies a new layout after it measures itself.
const LAYOUT_WAIT = { timeout: 5000 };

type InputHost = (typeof INPUT_HOSTS)[number];

/** Mounts `host`, adds a text reply and a conversational search reply, then resizes the page. */
async function mountReplies(host: InputHost, pageWidth: number) {
  const { instance, root } = await mountInputHost(host);
  await act(() =>
    instance.messaging.addMessage({
      id: 'text-reply',
      output: {
        generic: [
          { response_type: MessageResponseTypes.TEXT, text: TEXT_REPLY },
        ],
      },
    })
  );
  await act(() =>
    instance.messaging.addMessage({
      id: 'search-reply',
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.CONVERSATIONAL_SEARCH,
            text: SEARCH_ANSWER,
          },
        ],
      },
    })
  );
  await expect
    .element(page.getByText(SEARCH_ANSWER, { exact: true }))
    .toBeVisible();
  await page.viewport(pageWidth, 900);
  return { instance, root };
}

/** How far `text` starts from the chat's start edge, in either direction. */
function insetOf(text: string): number {
  const chat = page
    .getByTestId(PageObjectId.MAIN_PANEL)
    .element()
    .getBoundingClientRect();
  const box = page
    .getByText(text, { exact: true })
    .element()
    .getBoundingClientRect();
  return document.documentElement.dir === 'rtl'
    ? chat.right - box.right
    : box.left - chat.left;
}

afterEach(async () => {
  await resetInputHostPage();
});

describe.each(INPUT_HOSTS)('%s full-width reply', (host) => {
  contractSetup();

  it('lines up with a text reply in a narrow chat', async () => {
    await mountReplies(host, NARROW_PAGE_WIDTH);
    await expect
      .poll(() => insetOf(TEXT_REPLY), LAYOUT_WAIT)
      .toBe(NARROW_INSET);
    await expect
      .poll(() => insetOf(SEARCH_ANSWER), LAYOUT_WAIT)
      .toBe(NARROW_INSET);
  });

  it('keeps the inset of a text reply in a standard chat', async () => {
    await mountReplies(host, STANDARD_PAGE_WIDTH);
    await expect
      .poll(() => insetOf(TEXT_REPLY), LAYOUT_WAIT)
      .toBe(STANDARD_INSET);
    await expect
      .poll(() => insetOf(SEARCH_ANSWER), LAYOUT_WAIT)
      .toBe(STANDARD_INSET);
  });

  it('lines up with a text reply beside an open workspace', async () => {
    const { instance, root } = await mountReplies(host, WORKSPACE_PAGE_WIDTH);
    await act(() => instance.customPanels.getPanel(PanelType.WORKSPACE).open());
    await expect
      .poll(
        () => root.querySelector('cds-aichat-shell[workspace-in-container]'),
        LAYOUT_WAIT
      )
      .not.toBeNull();
    await expect
      .poll(() => insetOf(SEARCH_ANSWER) - insetOf(TEXT_REPLY), LAYOUT_WAIT)
      .toBe(0);
  });
});
