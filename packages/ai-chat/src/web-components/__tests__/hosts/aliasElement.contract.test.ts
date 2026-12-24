/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * `cds-aichat-custom-element` is a deprecated alias of `cds-aichat`. The same
 * class registers both tags, so markup that still uses the old tag boots and
 * behaves as it did. The other host suites run on `cds-aichat`; these cases
 * check the alias does the same.
 */

import { act, waitFor } from '@testing-library/react';

import {
  GenericItem,
  MessageResponseTypes,
  PageObjectId,
  ViewType,
} from '../../../aiChatEntry.js';
import {
  ALIAS_TAG,
  changeView,
  contractElement,
  contractSetup,
  getByTestId,
  headerTitle,
  isShownWithin,
  responseOf,
} from '../../../chat/__tests__/helpers/contract/index.js';
import ChatCustomElement from '../../cds-aichat-custom-element/cds-aichat-custom-element.js';

const HIDDEN = 'cds-aichat--hidden';

/** Connects the alias tag with these properties and attributes. */
function mount(
  properties: Record<string, unknown> = {},
  attributes: Record<string, string> = {}
) {
  return contractElement(ALIAS_TAG, {
    properties: { messaging: { skipWelcome: true }, ...properties },
    attributes,
  });
}

describe('the cds-aichat-custom-element alias', () => {
  contractSetup();

  it('is the 1.x class, a subclass of the cds-aichat class, under the old tag', () => {
    const current = customElements.get('cds-aichat');
    expect(current).toBeDefined();
    expect(customElements.get(ALIAS_TAG)).toBe(ChatCustomElement);
    expect(ChatCustomElement.is).toBe(ALIAS_TAG);
    expect(ChatCustomElement.prototype).toBeInstanceOf(current);
  });

  it('reads boolean and JSON attributes', async () => {
    await mount(
      {},
      { 'open-chat-by-default': '', header: '{"title":"Alias title"}' }
    );
    expect(headerTitle()).toBe('Alias title');
  });

  it('boots a chat that opens', async () => {
    const { instance, element } = await mount({ openChatByDefault: true });
    expect(element.localName).toBe(ALIAS_TAG);
    expect(element).toBeInstanceOf(customElements.get('cds-aichat'));
    expect(getByTestId(PageObjectId.MAIN_PANEL)).toBeTruthy();
    expect(instance.getState().viewState.mainWindow).toBe(true);
  });

  it('is hidden while the main window is closed, and not while it is open', async () => {
    const { instance, element } = await mount();
    expect(element.classList.contains(HIDDEN)).toBe(true);
    await changeView(instance, ViewType.MAIN_WINDOW);
    expect(element.classList.contains(HIDDEN)).toBe(false);
    await changeView(instance, ViewType.LAUNCHER);
    expect(element.classList.contains(HIDDEN)).toBe(true);
  });

  it('keeps renderUserDefinedResponse output in its own light DOM', async () => {
    const out = document.createElement('span');
    const { instance, element } = await mount({
      openChatByDefault: true,
      renderUserDefinedResponse: () => out,
    });
    await act(() =>
      instance.messaging.addMessage(
        responseOf('r1', [
          {
            response_type: MessageResponseTypes.USER_DEFINED,
            user_defined: {},
          } as GenericItem,
        ])
      )
    );
    await waitFor(() => expect(out.isConnected).toBe(true));
    expect(out.getRootNode()).toBe(document);
    expect(element.contains(out)).toBe(true);
    expect(isShownWithin(out, getByTestId(PageObjectId.MAIN_PANEL))).toBe(true);
  });

  it('forwards the prompt-container part', async () => {
    const { element } = await mount({ openChatByDefault: true });
    const inner = element.shadowRoot.querySelector('cds-aichat-container');
    expect(inner.getAttribute('exportparts')).toContain('prompt-container');
  });
});
