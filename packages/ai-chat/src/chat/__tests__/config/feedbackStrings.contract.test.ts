/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import {
  ChatContainerProps,
  ChatInstance,
  enLanguagePack,
  GenericItem,
} from '../../../aiChatEntry';
import {
  allByRole,
  contractChat,
  contractSetup,
  responseOf,
  textItem,
} from '../helpers/contract';

const DEFAULT_NAME = enLanguagePack.feedback_groupLabel;

/** Props for an open chat with no welcome request, using these strings. */
function openProps(
  strings?: ChatContainerProps['strings']
): Partial<ChatContainerProps> {
  return {
    openChatByDefault: true,
    messaging: { skipWelcome: true },
    strings,
  };
}

const groupsNamed = (name: string) => allByRole('group', name);

/** The text in the live regions under `root`, through open shadow roots. */
function announcedText(root: ParentNode = document): string {
  return Array.from(root.querySelectorAll('*'), (element) => {
    const own = element.hasAttribute('aria-live') ? element.textContent : '';
    return element.shadowRoot ? own + announcedText(element.shadowRoot) : own;
  }).join(' ');
}

/** Adds a response that asks for feedback. */
async function addFeedbackResponse(instance: ChatInstance) {
  const item = {
    ...textItem('Rate me'),
    message_item_options: { feedback: { is_on: true, id: 'fb' } },
  } as GenericItem;
  await act(() => instance.messaging.addMessage(responseOf('r1', [item])));
}

// @covers config.strings
describe('the name of the feedback thumbs group', () => {
  contractSetup();

  it('is the default text when strings leaves it out', async () => {
    const { instance } = await contractChat(openProps());
    await addFeedbackResponse(instance);
    await waitFor(() => expect(groupsNamed(DEFAULT_NAME)).toHaveLength(1));
  });

  it('is the text set through strings', async () => {
    const { instance } = await contractChat(
      openProps({ feedback_groupLabel: 'Contract group' })
    );
    await addFeedbackResponse(instance);
    await waitFor(() => expect(groupsNamed('Contract group')).toHaveLength(1));
    expect(groupsNamed(DEFAULT_NAME)).toHaveLength(0);
  });

  it('follows a strings update on a response already shown', async () => {
    const chat = await contractChat(
      openProps({ feedback_groupLabel: 'Group one' })
    );
    await addFeedbackResponse(chat.instance);
    await waitFor(() => expect(groupsNamed('Group one')).toHaveLength(1));
    await chat.rerender(openProps({ feedback_groupLabel: 'Group two' }));
    await waitFor(() => expect(groupsNamed('Group two')).toHaveLength(1));
    expect(groupsNamed('Group one')).toHaveLength(0);
  });

  it('is not read out with the response', async () => {
    const { instance } = await contractChat(
      openProps({ feedback_groupLabel: 'Contract group' })
    );
    await addFeedbackResponse(instance);
    await waitFor(() => expect(groupsNamed('Contract group')).toHaveLength(1));
    // One write carries everything the chat reads from the response.
    await waitFor(() => expect(announcedText()).toContain('Rate me'));
    expect(announcedText()).not.toContain('Contract group');
  });
});
