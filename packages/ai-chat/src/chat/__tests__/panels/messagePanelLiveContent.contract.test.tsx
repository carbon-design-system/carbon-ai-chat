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
  textItem,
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
  const write = (...items: GenericItem[]) =>
    act(() =>
      mount.instance.messaging.upsertMessage(
        MESSAGE_ID,
        MessageState.COMPLETE,
        () => responseOf(MESSAGE_ID, items)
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

  /** Writes a frame and a text item, and opens the frame's panel. */
  async function openFrameBesideText() {
    const chat = await mountChat();
    await chat.write(
      frame('First page', 'https://example.com/first'),
      textItem('Beside the frame.', 'text')
    );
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
    return chat;
  }

  it('keeps its page when an update removes only its item', async () => {
    const { mount, write, onError } = await openFrameBesideText();
    try {
      await write(textItem('Beside the frame, updated.', 'text'));
      await waitFor(() =>
        expect(
          allByRole('button', 'First pageexample.comhttps://example.com/first')
        ).toHaveLength(0)
      );
      expect(byRole('application', 'First page').getAttribute('src')).toBe(
        'https://example.com/first'
      );
      expect(onError).not.toHaveBeenCalled();
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('keeps its page when its item becomes another kind', async () => {
    const { mount, write, onError } = await openFrameBesideText();
    try {
      // The text item takes the frame's streaming ID, so it keeps the frame's local ID.
      await write(textItem('No longer a frame.', 'frame'));
      await waitFor(() =>
        expect(
          allByRole('button', 'First pageexample.comhttps://example.com/first')
        ).toHaveLength(0)
      );
      expect(byRole('application', 'First page').getAttribute('src')).toBe(
        'https://example.com/first'
      );
      expect(onError).not.toHaveBeenCalled();
    } finally {
      await act(async () => mount.unmount());
    }
  });

  // @covers instance.messaging.removeMessages
  it('closes when its message is removed after an update removed its item', async () => {
    const { mount, write, onError } = await openFrameBesideText();
    try {
      await write(textItem('Beside the frame, updated.', 'text'));
      await waitFor(() =>
        expect(
          allByRole('button', 'First pageexample.comhttps://example.com/first')
        ).toHaveLength(0)
      );
      expect(byRole('dialog', 'First page')).not.toBeNull();

      await act(() => mount.instance.messaging.removeMessages([MESSAGE_ID]));
      await waitFor(() =>
        expect(allByRole('dialog', 'First page')).toHaveLength(0)
      );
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

  // @covers instance.messaging.removeMessages
  it('closes when its message is removed', async () => {
    const { mount, write, onError } = await mountChat({
      conversationalSearch_toggleCitations: 'Show live sources',
    });
    try {
      await write(answer('First context. Cited fact.'));
      await click(await waitFor(() => byRole('button', 'Show live sources')));
      await click(await waitFor(() => byRole('button', 'Live source')));
      await waitFor(() =>
        expect(byRole('dialog', 'Live source')).not.toBeNull()
      );

      await act(() => mount.instance.messaging.removeMessages([MESSAGE_ID]));
      await waitFor(() =>
        expect(allByRole('dialog', 'Live source')).toHaveLength(0)
      );
      expect(onError).not.toHaveBeenCalled();
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('follows the citation it opened when the cards show in another order', async () => {
    // The card for the citation with ranges shows first, so its card position
    // differs from its position in `citations`. Each citation also points at
    // the other's position in `search_results`.
    const twoSources = (secondContext: string) =>
      ({
        response_type: MessageResponseTypes.CONVERSATIONAL_SEARCH,
        text: 'An answer supported by two sources.',
        citations: [
          { title: 'First source', text: 'First fact.', search_result_idx: 1 },
          {
            title: 'Second source',
            text: 'Second fact.',
            search_result_idx: 0,
            ranges: [{ start: 0, end: 9 }],
          },
        ],
        search_results: [
          { body: secondContext },
          { body: 'First context. First fact.' },
        ],
        streaming_metadata: { id: 'answer' },
      }) as GenericItem;
    const { mount, write, onError } = await mountChat({
      conversationalSearch_toggleCitations: 'Show live sources',
    });
    try {
      await write(twoSources('Old second context. Second fact.'));
      await click(await waitFor(() => byRole('button', 'Show live sources')));
      await click(await waitFor(() => byRole('button', 'Second source')));
      await waitFor(() =>
        expect(shownText(byRole('dialog', 'Second source'))).toContain(
          'Old second context.'
        )
      );

      await write(twoSources('New second context. Second fact.'));
      await waitFor(() =>
        expect(shownText(byRole('dialog', 'Second source'))).toContain(
          'New second context.'
        )
      );
      expect(onError).not.toHaveBeenCalled();
    } finally {
      await act(async () => mount.unmount());
    }
  });
});
