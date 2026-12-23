/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A silent user_defined item on both `cds-aichat-*` elements with no
 * `renderUserDefinedResponse`: no unnamed slot fires `slotchange`, and a
 * child with no `slot` attribute doesn't show. A real browser, because
 * happy-dom fires no `slotchange` when a slot is inserted with its name set.
 */

import { act, waitFor } from '@testing-library/react';

import { ChatInstance, GenericItem, PageObjectId } from '../../aiChatEntry';
import {
  ELEMENT_TAGS,
  addChunk,
  contractSetup,
  finalChunk,
  getByTestId,
  isShownWithin,
  mainPanelText,
  openElement,
  partialUserDefined,
  responseOf,
  textItem,
  userDefinedItem,
} from '../../chat/__tests__/helpers/contract';

const AFTER_SILENT = 'After the silent item';

/** Adds a response with these items inside `act`. */
async function addResponse(
  instance: ChatInstance,
  id: string,
  items: GenericItem[]
) {
  await act(() => instance.messaging.addMessage(responseOf(id, items)));
}

describe.each(ELEMENT_TAGS)('a silent user_defined item on %s', (tag) => {
  contractSetup();

  it.each(['full', 'streamed'] as const)(
    'fires no slotchange for a silent item (%s)',
    async (delivery) => {
      const { instance, element } = await openElement(tag);
      const loose = document.createElement('div');
      loose.textContent = 'Loose child';
      await act(async () => {
        element.appendChild(loose);
      });
      const unnamedSlotChanges: EventTarget[] = [];
      element.shadowRoot.addEventListener('slotchange', (event) => {
        if ((event.target as HTMLSlotElement).name === '') {
          unnamedSlotChanges.push(event.target);
        }
      });

      const silent = userDefinedItem('s1', { silent: true });
      const items = [silent, textItem(AFTER_SILENT, 't1')];
      if (delivery === 'full') {
        await addResponse(instance, 'r1', items);
      } else {
        await addChunk(
          instance,
          partialUserDefined('r1', 's1', { silent: true })
        );
        await addChunk(instance, finalChunk('r1', items));
      }
      await waitFor(() => expect(mainPanelText()).toContain(AFTER_SILENT));
      await (element as { updateComplete?: Promise<unknown> }).updateComplete;
      // A frame, so any slotchange the update queued has been delivered.
      await new Promise(requestAnimationFrame);

      expect({
        unnamedSlotChanges: unnamedSlotChanges.length,
        shown: isShownWithin(loose, getByTestId(PageObjectId.MAIN_PANEL)),
      }).toEqual({ unnamedSlotChanges: 0, shown: false });
    }
  );
});
