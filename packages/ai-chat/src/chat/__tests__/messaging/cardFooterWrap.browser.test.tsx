/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Card footer buttons, measured in a real browser. Carbon's card footer lays
 * its children out in one row, so the buttons need their own wrapping row to
 * stay inside a narrow card.
 */

import React from 'react';
import { act, render } from '@testing-library/react';
import { userEvent } from 'vitest/browser';

import { ChatContainer } from '../../../react/ChatContainer';
import type { ChatInstance } from '../../../types/instance/ChatInstance';
import {
  ButtonItemType,
  MessageResponseTypes,
  WidthOptions,
  type GenericItem,
} from '../../../types/messaging/Messages';
import {
  createBaseConfig,
  getChatShadowRoot,
  setupAfterEach,
  setupBeforeEach,
} from '../helpers/chat';
import { accessibleName, deepActiveElement } from '../helpers/contract/dom';
import { untilCalled, untilDom } from '../helpers/waits';

const LABELS = ['Book a table', 'See the menu', 'Call the restaurant'];

beforeEach(() => {
  setupBeforeEach();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

afterEach(() => {
  setupAfterEach();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

async function mountChat(): Promise<{
  instance: ChatInstance;
  root: ShadowRoot;
}> {
  let instance: ChatInstance;
  const after = vi.fn();
  render(
    <ChatContainer
      {...createBaseConfig()}
      openChatByDefault
      homescreen={{ isOn: false }}
      messaging={{ skipWelcome: true, customSendMessage: async () => {} }}
      onBeforeRender={(chat) => {
        instance = chat;
      }}
      onAfterRender={after}
    />
  );
  await untilCalled(after);
  return { instance, root: getChatShadowRoot() };
}

function postBack(label: string): GenericItem {
  return {
    response_type: MessageResponseTypes.BUTTON,
    button_type: ButtonItemType.POST_BACK,
    label,
    value: { input: { text: label } },
  } as GenericItem;
}

describe('card footer buttons', () => {
  it('three buttons in a small card wrap inside the card', async () => {
    const { instance, root } = await mountChat();
    await act(() =>
      instance.messaging.addMessage({
        id: 'narrow-card',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.CARD,
              max_width: WidthOptions.SMALL,
              body: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Pick a next step.',
                },
              ],
              footer: LABELS.map(postBack),
            } as GenericItem,
          ],
        },
      })
    );

    const findButtons = () =>
      Array.from(
        root.querySelectorAll<HTMLElement>(
          '.cds-aichat--card-message-component cds-card-footer cds-button'
        )
      );
    await untilDom([root], () => {
      const found = findButtons();
      expect(found.map((button) => button.textContent.trim())).toEqual(LABELS);
      for (const button of found) {
        expect(button.getBoundingClientRect().width).toBeGreaterThan(0);
      }
    });
    const buttons = findButtons();
    const card = root
      .querySelector<HTMLElement>('.cds-aichat--card-message-component')
      .getBoundingClientRect();
    expect(card.width).toBeLessThanOrEqual(291);

    for (const button of buttons) {
      const box = button.getBoundingClientRect();
      expect(box.left).toBeGreaterThanOrEqual(card.left);
      expect(box.right).toBeLessThanOrEqual(card.right);
    }
    // The buttons keep their own widths, so they take more than one row.
    const rows = new Set(
      buttons.map((button) => Math.round(button.getBoundingClientRect().top))
    );
    expect(rows.size).toBeGreaterThan(1);

    // The row adds no stop: Tab still moves from button to button, in order,
    // and each keeps its label as its name.
    const focused = () => {
      const control = deepActiveElement();
      return (control.getRootNode() as ShadowRoot).host ?? control;
    };
    buttons[0].focus();
    const order = [focused()];
    await userEvent.keyboard('{Tab}');
    order.push(focused());
    await userEvent.keyboard('{Tab}');
    order.push(focused());
    expect(order).toEqual(buttons);
    expect(
      buttons.map((button) =>
        accessibleName(button.shadowRoot.querySelector('button'))
      )
    ).toEqual(LABELS);
  });
});
