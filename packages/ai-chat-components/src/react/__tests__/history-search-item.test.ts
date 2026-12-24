/**
 * @jest-environment-options {"customExportConditions": ["browser"]}
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/* eslint jsdoc/check-tag-names: ["error", { "definedTags": ["jest-environment-options"] }] */

import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import HistorySearchItem from '@carbon/ai-chat-components/es/react/history/history-search-item.js';
import type HistorySearchItemElement from '@carbon/ai-chat-components/es/components/chat-history/src/history-search-item.js';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

test('forwards disabled updates to the same element and selects only while enabled', async () => {
  const onSelected = jest.fn();
  let originalElement: HistorySearchItemElement | undefined;
  let expectedEvents = 0;
  for (const disabled of [false, true, false]) {
    await act(async () =>
      root.render(
        React.createElement(HistorySearchItem, {
          id: 'chat-1',
          name: 'My chat',
          disabled,
          onSelected,
        })
      )
    );
    const element = container.querySelector(
      'cds-aichat-history-search-item'
    ) as HistorySearchItemElement;
    await element.updateComplete;
    if (originalElement) {
      expect(element).toBe(originalElement);
    }
    originalElement = element;
    expect(element.disabled).toBe(disabled);
    expect(element.hasAttribute('disabled')).toBe(disabled);
    const button = element.shadowRoot!.querySelector(
      'button'
    ) as HTMLButtonElement;
    expect(button.disabled).toBe(disabled);
    element.click();
    if (!disabled) {
      expectedEvents++;
    }
    expect(onSelected).toHaveBeenCalledTimes(expectedEvents);
  }
  expect(onSelected).toHaveBeenCalledTimes(2);
  expect(onSelected.mock.calls[0][0].detail).toEqual({
    itemId: 'chat-1',
    itemName: 'My chat',
    element: originalElement,
  });
});
