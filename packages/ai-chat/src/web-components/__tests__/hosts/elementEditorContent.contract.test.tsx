/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Content the input renders for a host, on the two `cds-aichat-*` elements:
 * `renderCustomToken` chips and a custom autocomplete list. Both sit in the
 * element's own light DOM, page DOM, and project into the input through
 * slots.
 */

import React from 'react';
import { act, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/core';

import {
  ChatInstance,
  PageObjectId,
  SuggestionItem,
} from '../../../aiChatEntry.js';
import {
  ELEMENT_TAGS,
  byRole,
  click,
  contractSetup,
  getByTestId,
  isInFlatTree,
  isShownWithin,
  openElement,
} from '../../../chat/__tests__/helpers/contract/index.js';

const ALICE: SuggestionItem = { id: 'alice', label: 'Alice', value: '@alice' };

/** Loads and focuses the element's rich editor. */
async function focusEditor(instance: ChatInstance): Promise<Editor> {
  const editor = await act(async () => instance.input.getEditor());
  await act(async () => {
    editor.commands.focus();
  });
  return editor;
}

/** Inserts text at the caret through the public editor handle. */
async function insert(editor: Editor, text: string): Promise<void> {
  await act(async () => {
    editor.commands.insertContent(text);
  });
}

// @covers config.input.mention export.aiChatEntry.renderInLightDom
describe.each(ELEMENT_TAGS)('renderCustomToken on %s', (tag) => {
  contractSetup();

  it('shows a chosen mention’s chip in the input, from the element’s light DOM', async () => {
    const chip = document.createElement('span');
    chip.textContent = 'Custom Alice';
    const { instance, element } = await openElement(tag, {
      input: {
        mention: {
          trigger: '@',
          items: [ALICE],
          renderCustomToken: () => chip,
        },
      },
    });
    const editor = await focusEditor(instance);
    await insert(editor, '@al');
    await waitFor(() => expect(byRole('option', 'Alice')).toBeTruthy());
    await click(byRole('option', 'Alice'));
    await waitFor(() =>
      expect(isShownWithin(chip, getByTestId(PageObjectId.INPUT))).toBe(true)
    );
    expect(chip.getRootNode()).toBe(document);
    expect(element.contains(chip)).toBe(true);
  });

  it('takes the chip out of the element when the mention leaves the input', async () => {
    const chip = document.createElement('span');
    chip.textContent = 'Custom Alice';
    const { instance } = await openElement(tag, {
      input: {
        mention: {
          trigger: '@',
          items: [ALICE],
          renderCustomToken: () => chip,
        },
      },
    });
    const editor = await focusEditor(instance);
    await insert(editor, '@al');
    await waitFor(() => expect(byRole('option', 'Alice')).toBeTruthy());
    await click(byRole('option', 'Alice'));
    await waitFor(() => expect(chip.isConnected).toBe(true));
    await act(async () => {
      editor.commands.clearContent();
    });
    await waitFor(() => expect(chip.isConnected).toBe(false));
  });
});

// @covers config.input.autocomplete
describe.each(ELEMENT_TAGS)('autocomplete renderCustomList on %s', (tag) => {
  contractSetup();

  it('renders a React custom list in the element’s light DOM', async () => {
    const { instance, element } = await openElement(tag, {
      input: {
        autocomplete: {
          items: [{ id: 'result', label: 'alpha beta result' }],
          minQueryLength: 1,
          renderCustomList: () => (
            <ul role="listbox" aria-label="Custom suggestions">
              <li role="option" aria-selected={false}>
                alpha beta result
              </li>
            </ul>
          ),
        },
      },
    });
    const editor = await focusEditor(instance);
    await insert(editor, 'alpha');
    const list = await waitFor(() => byRole('listbox', 'Custom suggestions'));
    expect(list.getRootNode()).toBe(document);
    expect(element.contains(list)).toBe(true);
    expect(isInFlatTree(list)).toBe(true);
  });
});
