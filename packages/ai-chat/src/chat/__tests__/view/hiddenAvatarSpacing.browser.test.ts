/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Where replies and requests sit, with the avatar shown and with `hideAvatar` on, measured in a real browser. Hiding the avatar moves nothing,
 * and a name that wraps keeps its space. The reply's own inset comes from the
 * cascade between the chat's styles and the row element's.
 */

import { act } from '@testing-library/react';
import { page } from 'vitest/browser';

import {
  PageObjectId,
  UserType,
  type MessageResponse,
  type PublicConfig,
} from '../../../aiChatEntry';
import { contractSetup, flatParent, textResponse } from '../helpers/contract';
import {
  INPUT_HOSTS,
  mountInputHost,
  resetInputHostPage,
} from '../helpers/browserInput';

const REQUEST = 'A request above the reply';
const REPLY = 'A reply with a byline';
const NEXT_REQUEST = 'A request below the reply';
// From a reply down to the next request's bubble.
const REQUEST_GAP = 52;
// Its byline also has the button that shows the reasoning steps, which is
// taller than the label.
const reasoning = { content: 'How the reply was made' };
// Wraps to two lines in a narrow chat.
const LONG_NAME = 'Human Resources Benefits Assistant';
const withReasoning: MessageResponse = {
  ...textResponse(REPLY),
  message_options: { reasoning },
};
const withLongName: MessageResponse = {
  ...textResponse(REPLY),
  message_options: {
    reasoning,
    response_user_profile: {
      id: 'long-name',
      nickname: LONG_NAME,
      user_type: UserType.BOT,
    },
  },
};
// The host is the page width less 352px (see `mountInputHost`). A narrow chat
// puts 8px more between a request and the reply.
const CASES: [string, MessageResponse, number, number][] = [
  ['a reply in a narrow chat', textResponse(REPLY), 640, 72], // a 288px chat
  ['a reply in a standard chat', textResponse(REPLY), 760, 64], // a 408px chat
  ['a reply in a wide chat', textResponse(REPLY), 1360, 64], // a 1008px chat
  ['a reply with reasoning steps', withReasoning, 760, 64],
  ['a reply whose name wraps', withLongName, 640, 88],
];
// The inset of every reply without an avatar.
const INSET = 16;
// The chat applies a new layout after it measures itself.
const LAYOUT_WAIT = { timeout: 5000 };

type InputHost = (typeof INPUT_HOSTS)[number];

/** The bubble of the request with this text. */
function bubbleOf(text: string): Element {
  let bubble: Node = page.getByText(text, { exact: true }).element();
  while (!(
    bubble instanceof Element && bubble.matches('.cds-aichat--sent--bubble')
  )) {
    bubble = flatParent(bubble);
  }
  return bubble;
}

/** The distance from the request's bubble down to the reply's text. */
function replyGap(): number {
  const reply = page.getByText(REPLY, { exact: true }).element();
  return (
    reply.getBoundingClientRect().top -
    bubbleOf(REQUEST).getBoundingClientRect().bottom
  );
}

/** How far the reply's text starts from the chat's start edge, in either direction. */
function replyInset(): number {
  const chat = page
    .getByTestId(PageObjectId.MAIN_PANEL)
    .element()
    .getBoundingClientRect();
  const reply = page
    .getByText(REPLY, { exact: true })
    .element()
    .getBoundingClientRect();
  return document.documentElement.dir === 'rtl'
    ? chat.right - reply.right
    : reply.left - chat.left;
}

async function mountReply(
  host: InputHost,
  response: MessageResponse,
  pageWidth: number,
  config: Partial<PublicConfig> = {}
) {
  const mount = await mountInputHost(host, config);
  await page.viewport(pageWidth, 900);
  await act(() => mount.instance.send(REQUEST));
  await act(() => mount.instance.messaging.addMessage(response));
  await expect.element(page.getByText(REPLY, { exact: true })).toBeVisible();
  return mount;
}

afterEach(async () => {
  await resetInputHostPage();
});

describe.each(INPUT_HOSTS)('%s reply', (host) => {
  contractSetup();

  it.each(CASES)(
    'keeps %s in place with and without the avatar',
    async (_name, response, pageWidth, distance) => {
      const { root, update } = await mountReply(host, response, pageWidth);
      await expect.poll(replyGap, LAYOUT_WAIT).toBeCloseTo(distance, 0);
      await update({ hideAvatar: true });
      await expect
        .poll(() => root.querySelector('[row-type="response"][hide-avatar]'))
        .not.toBeNull();
      await expect.poll(replyGap, LAYOUT_WAIT).toBeCloseTo(distance, 0);
    }
  );

  it.each([
    ['narrow', 640],
    ['standard', 760],
  ])(
    'keeps its inset without the avatar in a %s chat',
    async (_name, pageWidth) => {
      await mountReply(host, textResponse(REPLY), pageWidth, {
        hideAvatar: true,
      });
      await expect.poll(replyInset, LAYOUT_WAIT).toBeCloseTo(INSET, 0);
    }
  );

  it('does not move the next request', async () => {
    const { instance, root, update } = await mountReply(
      host,
      textResponse(REPLY),
      760
    );
    await act(() => instance.send(NEXT_REQUEST));
    await expect
      .element(page.getByText(NEXT_REQUEST, { exact: true }))
      .toBeVisible();
    const gap = () =>
      bubbleOf(NEXT_REQUEST).getBoundingClientRect().top -
      page.getByText(REPLY, { exact: true }).element().getBoundingClientRect()
        .bottom;
    await expect.poll(gap, LAYOUT_WAIT).toBeCloseTo(REQUEST_GAP, 0);
    await update({ hideAvatar: true });
    await expect
      .poll(() => root.querySelector('[row-type="response"][hide-avatar]'))
      .not.toBeNull();
    await expect.poll(gap, LAYOUT_WAIT).toBeCloseTo(REQUEST_GAP, 0);
  });
});
