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
  type GenericItem,
  MessageResponseTypes,
  MessageState,
} from '../../../aiChatEntry';
import {
  allByRole,
  byRole,
  click,
  contractChat,
  contractSetup,
  deepActiveElement,
  focusIsInInput,
  responseOf,
  shownText,
} from '../helpers/contract';

const MESSAGE_ID = 'live-panel-source';

/** Mounts an open chat and returns a function that writes its one response. */
async function mountChat(strings: Record<string, string> = {}) {
  const onError = vi.fn();
  const mount = await contractChat({
    openChatByDefault: true,
    messaging: { skipWelcome: true },
    strings,
    onError,
  });
  const write = (item: GenericItem) =>
    act(() =>
      mount.instance.messaging.upsertMessage(
        MESSAGE_ID,
        MessageState.COMPLETE,
        () => responseOf(MESSAGE_ID, [item])
      )
    );
  return { mount, write, onError };
}

// @covers instance.messaging.upsertMessage response-type.iframe
describe('iframe panel live content', () => {
  contractSetup();

  const frame = (title: string, source: string) =>
    ({
      response_type: MessageResponseTypes.IFRAME,
      source,
      title,
      streaming_metadata: { id: 'frame' },
    }) as GenericItem;

  it('shows the page and title its item has now', async () => {
    const { mount, write, onError } = await mountChat();
    try {
      await write(frame('First page', 'https://example.com/first'));
      await click(
        await waitFor(() =>
          byRole('button', 'First pageexample.comhttps://example.com/first')
        )
      );
      await waitFor(() =>
        expect(byRole('application', 'First page').getAttribute('src')).toBe(
          'https://example.com/first'
        )
      );

      await write(frame('Second page', 'https://example.com/second'));
      await waitFor(() =>
        expect(byRole('application', 'Second page').getAttribute('src')).toBe(
          'https://example.com/second'
        )
      );
      expect(byRole('dialog', 'Second page')).not.toBeNull();
      expect(onError).not.toHaveBeenCalled();
    } finally {
      await act(async () => mount.unmount());
    }
  });

  // @covers instance.messaging.removeMessages
  it('closes when its message is removed, and moves focus to the input', async () => {
    const { mount, write, onError } = await mountChat();
    try {
      await write(frame('First page', 'https://example.com/first'));
      await click(
        await waitFor(() =>
          byRole('button', 'First pageexample.comhttps://example.com/first')
        )
      );
      // Opening the panel moves focus into it.
      await waitFor(() =>
        expect(deepActiveElement()).toBe(byRole('application', 'First page'))
      );

      await act(() => mount.instance.messaging.removeMessages([MESSAGE_ID]));
      await waitFor(() =>
        expect(allByRole('dialog', 'First page')).toHaveLength(0)
      );
      // The opener went with the message, so the shell's fallback focuses the input.
      await waitFor(() => expect(focusIsInInput()).toBe(true));
      expect(onError).not.toHaveBeenCalled();
    } finally {
      await act(async () => mount.unmount());
    }
  });
});

// @covers instance.messaging.upsertMessage response-type.conversational_search
describe('citation panel live content', () => {
  contractSetup();

  const answer = (context: string) =>
    ({
      response_type: MessageResponseTypes.CONVERSATIONAL_SEARCH,
      text: 'An answer supported by the live source.',
      citations: [
        { title: 'Live source', text: 'Cited fact.', search_result_idx: 0 },
      ],
      search_results: [{ body: context }],
      streaming_metadata: { id: 'answer' },
    }) as GenericItem;

  it('shows the search result its citation has now', async () => {
    const { mount, write, onError } = await mountChat({
      conversationalSearch_toggleCitations: 'Show live sources',
    });
    try {
      await write(answer('First context. Cited fact.'));
      await click(await waitFor(() => byRole('button', 'Show live sources')));
      await click(await waitFor(() => byRole('button', 'Live source')));
      await waitFor(() =>
        expect(shownText(byRole('dialog', 'Live source'))).toContain(
          'First context.'
        )
      );

      await write(answer('Second context. Cited fact.'));
      await waitFor(() =>
        expect(shownText(byRole('dialog', 'Live source'))).toContain(
          'Second context.'
        )
      );
      expect(onError).not.toHaveBeenCalled();
    } finally {
      await act(async () => mount.unmount());
    }
  });
});
