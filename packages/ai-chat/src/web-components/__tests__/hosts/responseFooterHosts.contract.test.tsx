/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The response footer through each of the four hosts: React `ChatContainer`
 * and `ChatCustomElement`, and the `cds-aichat-container` and
 * `cds-aichat-custom-element` elements. Each takes
 * `renderCustomResponseFooter`, shows its footer under a response, and never
 * calls it for the user's own message. The 1.x name,
 * `renderCustomMessageFooter`, renders no footer.
 */

import React from 'react';
import { act, waitFor } from '@testing-library/react';

import type {
  ChatInstance,
  ChatContainerProps,
  ChatCustomElementProps,
  GenericItem,
  MessageResponse,
  RenderCustomResponseFooter,
  RenderCustomResponseFooterState,
} from '../../../aiChatEntry';
import {
  contractChat,
  contractCustomElementChat,
  contractSetup,
  fakeBackend,
  mainPanelText,
  openElement,
  responseOf,
  textItem,
} from '../../../chat/__tests__/helpers/contract';

/** What a host's footer callback reports for each call. */
type OnFooter = (slotName: string, message: MessageResponse) => void;

/**
 * Mounts a host, open and with no welcome request, with a footer callback
 * under `propName`. The callback reports each call to `onFooter` and renders
 * `footer <slot name>`.
 */
type MountHost = (
  propName: string,
  onFooter: OnFooter
) => Promise<{ instance: ChatInstance }>;

/** A React footer render prop that reports each call. */
function reactFooter(onFooter: OnFooter): RenderCustomResponseFooter {
  return function renderFooter(slotName, message) {
    onFooter(slotName, message);
    return React.createElement('span', null, `footer ${slotName}`);
  };
}

/** A web-component footer callback that reports each call. */
const elementFooter =
  (onFooter: OnFooter) => (state: RenderCustomResponseFooterState) => {
    onFooter(state.slotName, state.message);
    const span = document.createElement('span');
    span.textContent = `footer ${state.slotName}`;
    return span;
  };

const backendConfig = () => ({
  openChatByDefault: true,
  messaging: {
    skipWelcome: true,
    customSendMessage: fakeBackend({ autoResolve: true }).customSendMessage,
  },
});

const HOSTS: [string, MountHost][] = [
  [
    'ChatContainer',
    (propName, onFooter) =>
      contractChat({
        ...backendConfig(),
        [propName]: reactFooter(onFooter),
      } as Partial<ChatContainerProps>),
  ],
  [
    'ChatCustomElement',
    (propName, onFooter) =>
      contractCustomElementChat({
        ...backendConfig(),
        [propName]: reactFooter(onFooter),
      } as Partial<ChatCustomElementProps>),
  ],
  [
    'cds-aichat-container',
    (propName, onFooter) =>
      openElement('cds-aichat-container', {
        ...backendConfig(),
        [propName]: elementFooter(onFooter),
      }),
  ],
  [
    'cds-aichat-custom-element',
    (propName, onFooter) =>
      openElement('cds-aichat-custom-element', {
        ...backendConfig(),
        [propName]: elementFooter(onFooter),
      }),
  ],
];

function footerItem(slotName: string): GenericItem {
  return {
    ...textItem('With a footer'),
    message_item_options: {
      custom_footer_slot: { slot_name: slotName },
    },
  } as GenericItem;
}

/** Sends a user message, then adds a response whose item has a footer. */
async function sendThenRespond(instance: ChatInstance) {
  await act(() => instance.send('A question'));
  await act(() =>
    instance.messaging.addMessage(responseOf('r1', [footerItem('footer-a')]))
  );
}

// @covers react.ChatContainer.renderCustomResponseFooter react.ChatCustomElement.renderCustomResponseFooter element.cds-aichat-container.renderCustomResponseFooter element.cds-aichat-custom-element.renderCustomResponseFooter
describe.each(HOSTS)('renderCustomResponseFooter on %s', (_name, mount) => {
  contractSetup();

  it('shows the footer under the response and is never called for the request', async () => {
    const onFooter = vi.fn<OnFooter>();
    const { instance } = await mount('renderCustomResponseFooter', onFooter);
    await sendThenRespond(instance);

    await waitFor(() => expect(mainPanelText()).toContain('footer footer-a'));
    // The user's message is in the conversation too, with no footer call.
    expect(mainPanelText()).toContain('You said');
    const messageIds = onFooter.mock.calls.map(([, message]) => message.id);
    expect(new Set(messageIds)).toEqual(new Set(['r1']));
    expect(mainPanelText().match(/footer footer-a/g)).toHaveLength(1);
  });

  it('renders no footer for the 1.x renderCustomMessageFooter', async () => {
    const onFooter = vi.fn<OnFooter>();
    const { instance } = await mount('renderCustomMessageFooter', onFooter);
    await sendThenRespond(instance);

    await waitFor(() => expect(mainPanelText()).toContain('With a footer'));
    // Give a footer that would follow the item a few turns to show up.
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(onFooter).not.toHaveBeenCalled();
    expect(mainPanelText()).not.toContain('footer footer-a');
  });
});
