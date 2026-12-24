/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import type { JSONContent } from '@tiptap/core';

import {
  BusEventType,
  PageObjectId,
  getRawText,
  type BusEventPreSend,
} from '../../../aiChatEntry';
import {
  click,
  contractSetup,
  flatChildren,
  getByTestId,
  openChat,
  shownText,
  typeText,
} from '../helpers/contract';

/** A doc with one paragraph for each of these texts. */
function paragraphs(...texts: string[]): JSONContent {
  return {
    type: 'doc',
    content: texts.map((text) => ({
      type: 'paragraph',
      content: [{ type: 'text', text }],
    })),
  };
}

/** One paragraph, with a line break between each of these lines. */
function lineBreaks(...lines: string[]): JSONContent {
  const content = lines.flatMap((text, index): JSONContent[] => [
    ...(index ? [{ type: 'hardBreak' }] : []),
    ...(text ? [{ type: 'text', text }] : []),
  ]);
  return { type: 'doc', content: [{ type: 'paragraph', content }] };
}

/** The shown text, with "\n" for a line break and "\n\n" for a gap. */
function shownBreaks(root: Node): string {
  const read = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent.replace(/\s+/g, ' ');
    }
    if (!(node instanceof Element) || node.localName === 'style') {
      return '';
    }
    if (node.localName === 'br') {
      return '\n';
    }
    const text = flatChildren(node).map(read).join('');
    return node.localName === 'p' ? `${text.trim()}\n\n` : text;
  };
  return read(root).trim();
}

/** Waits for the user bubble that shows "Line one", then "Line two". */
function bubble(): Promise<Element> {
  const find = (node: Node): Element[] =>
    node instanceof Element && node.getAttribute('role') === 'heading'
      ? [node]
      : flatChildren(node).flatMap(find);
  return waitFor(() => {
    const matches = find(getByTestId(PageObjectId.MAIN_PANEL)).filter((node) =>
      /Line one\s*Line two/.test(shownText(node))
    );
    if (matches.length !== 1) {
      throw new Error(`expected one user bubble, found ${matches.length}`);
    }
    return matches[0];
  });
}

const GAP = 'Line one\n\nLine two';
const BREAK = 'Line one\nLine two';

describe('line breaks and blank lines in the user bubble', () => {
  contractSetup();

  it.each([
    { name: 'one line break', draft: BREAK, shown: BREAK },
    { name: 'one blank line', draft: GAP, shown: GAP },
    { name: 'two blank lines', draft: 'Line one\n\n\nLine two', shown: GAP },
    {
      name: 'three blank lines',
      draft: 'Line one\n\n\n\nLine two',
      shown: GAP,
    },
    { name: 'leading blank lines', draft: `\n\n${GAP}`, shown: GAP },
    { name: 'trailing blank lines', draft: `${GAP}\n\n`, shown: GAP },
  ])('draws a typed draft with $name as typed', async ({ draft, shown }) => {
    const { backend } = await openChat();
    await typeText(draft);
    await click(getByTestId(PageObjectId.INPUT_SEND));

    expect(shownBreaks(await bubble())).toBe(shown);
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    const { input } = backend.requests[0].request;
    expect(input.text).toBe(draft);
    expect(getRawText(input.display_content)).toBe(draft);
  });

  it('keeps the blank line when a pre:send handler rewrites the text', async () => {
    const { instance, backend } = await openChat();
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.data.input.text = 'rewritten';
      },
    });
    await typeText(GAP);
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await waitFor(() => expect(backend.requests).toHaveLength(1));

    expect(backend.requests[0].request.input.text).toBe('rewritten');
    expect(shownBreaks(await bubble())).toBe(GAP);
  });

  it('keeps the blank line when an updateRequest changes only the text', async () => {
    const { instance, backend } = await openChat();
    await typeText(GAP);
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    const { id } = backend.requests[0].request;
    await act(() =>
      instance.messaging.updateRequest(id, { input: { text: 'edited' } })
    );

    const stored = instance.state.get().messages.find((each) => each.id === id);
    expect(stored).toMatchObject({ input: { text: 'edited' } });
    expect(shownBreaks(await bubble())).toBe(GAP);
  });

  it.each([
    {
      name: 'one line break in a paragraph',
      doc: lineBreaks('Line one', 'Line two'),
      shown: BREAK,
    },
    {
      name: 'two line breaks in a paragraph',
      doc: lineBreaks('Line one', '', 'Line two'),
      shown: GAP,
    },
    {
      name: 'two paragraphs',
      doc: paragraphs('Line one', 'Line two'),
      shown: GAP,
    },
  ])('draws $name the same live and from history', async ({ doc, shown }) => {
    // The bubble draws the document, so its breaks don't depend on the text.
    const input = { text: 'other', display_content: doc };
    const live = await openChat();
    await act(() => live.instance.messaging.send({ input }));
    expect(shownBreaks(await bubble())).toBe(shown);

    await act(() => live.instance.messaging.restartConversation());
    await waitFor(() =>
      expect(live.instance.state.get().messages).toHaveLength(0)
    );
    await act(() =>
      live.instance.messaging.insertHistory([
        { message: { id: 'saved', input }, time: '2024-01-01T00:00:00.000Z' },
      ])
    );
    expect(shownBreaks(await bubble())).toBe(shown);
  });
});
