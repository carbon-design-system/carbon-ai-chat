/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act } from '@testing-library/react';

import {
  PanelType,
  ViewType,
  WriteableElementName,
} from '../../../aiChatEntry';
import {
  changeView,
  contractChat,
  contractSetup,
  deepActiveElement,
  focusHostButton,
  pause,
} from '../helpers/contract';

// @covers instance.requestFocus state.customPanels.history.isOpen
describe('requestFocus while the history panel covers the chat', () => {
  contractSetup();
  afterEach(() => vi.restoreAllMocks());

  it('returns true and moves focus to the first control in the history panel', async () => {
    const { instance } = await contractChat({
      messaging: { skipWelcome: true },
      history: { isOn: true },
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    const row = document.createElement('button');
    row.textContent = 'Contract earlier chat';
    // happy-dom has no layout, and only a control with a box takes focus.
    vi.spyOn(row, 'getClientRects').mockReturnValue([
      new DOMRect(0, 0, 100, 20),
    ] as unknown as DOMRectList);
    await act(async () => {
      instance.writeableElements[
        WriteableElementName.HISTORY_PANEL_ELEMENT
      ].append(row);
      await instance.customPanels.getPanel(PanelType.HISTORY).open();
    });
    // Let the panel finish opening, so only requestFocus can move focus below.
    await pause(600);
    const pageButton = focusHostButton();
    expect(deepActiveElement()).toBe(pageButton);
    let result: boolean | void;
    await act(async () => {
      result = instance.requestFocus();
    });
    expect(result).toBe(true);
    expect(deepActiveElement()).toBe(row);
  });
});
