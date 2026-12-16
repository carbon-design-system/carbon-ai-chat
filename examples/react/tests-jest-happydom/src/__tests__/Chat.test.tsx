/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Title: Chat smoke + shadow-DOM tests under happy-dom.
 *
 * Demonstrates: that Jest with the happy-dom test environment can mount
 * Chat, traverse its Lit-backed shadow DOM via PageObjectId selectors,
 * and observe slot + user_defined render paths -- all without a real
 * browser. Each test renders the chat fullscreen and open by default, so
 * no test needs to open it first.
 *
 * APIs exercised: Chat, PageObjectId, MessageResponseTypes,
 * messaging.customSendMessage, instance.messaging.addMessage,
 * renderUserDefinedResponse, renderWriteableElements, waitFor.
 *
 * Start reading at: `chatProps` and the first describe block; each `it` is
 * independent and exercises one runner-level concern (smoke, open chat
 * controls, slot projection, shadow-DOM PageObjectId lookup, custom
 * response render).
 */

import React from 'react';
import { waitFor } from '@testing-library/react';
import { Chat, PageObjectId, MessageResponseTypes } from '@carbon/ai-chat';
import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';
import { TEST_TIMEOUT, WAIT_FOR_TIMEOUT } from './constants';
import {
  renderChat,
  sendUserMessage,
  waitForChatElement,
  waitForOpenChat,
} from './helpers';

// A fullscreen chat, open from the start, with no minimize button: the
// tests reach its controls without a launcher to click.
const chatProps = {
  className: 'chat-under-test',
  layout: { showFrame: false },
  openChatByDefault: true,
  header: { hideMinimizeButton: true },
};

// happy-dom (unlike many minimal DOM stubs) implements shadow DOM and
// runs Lit upgrades, so PageObjectId-based queries inside shadowRoot
// behave the same as in a real browser.
describe('Chat', () => {
  it('should render the chat component', async () => {
    // Render Chat with an inline customSendMessage so we can inject a deterministic
    // AI response without hitting a backend or wiring up WebSocket plumbing.
    const { container } = await renderChat(
      <Chat
        {...chatProps}
        messaging={{
          customSendMessage(_request, _requestOptions, instance) {
            instance.messaging.addMessage({
              output: {
                generic: [
                  {
                    response_type: MessageResponseTypes.TEXT,
                    text: 'Hello! How can I help you today?',
                  },
                ],
              },
            });
          },
        }}
        data-testid="chat"
        renderWriteableElements={{
          headerBottomElement: (
            <div data-testid="custom-header">Custom Header Content</div>
          ),
        }}
      />
    );

    // renderChat waits for the widget to be ready, so the element is guaranteed here.
    const customElement = await waitForChatElement(container);
    expect(customElement).toBeInTheDocument();
  });

  it('should show the open chat controls', async () => {
    // Check happy-dom exposes the same shadow-rooted surface users see in production.
    const { container } = await renderChat(
      <Chat
        {...chatProps}
        messaging={{
          customSendMessage(_request, _requestOptions, instance) {
            instance.messaging.addMessage({
              output: {
                generic: [
                  {
                    response_type: MessageResponseTypes.TEXT,
                    text: 'Welcome! How can I help you?',
                  },
                ],
              },
            });
          },
        }}
      />
    );

    const customElement = await waitForChatElement(container);
    // `waitForOpenChat` waits for the main panel and returns the shadow root that holds it.
    const shadowRoot = await waitForOpenChat(customElement);

    // Everything inside the widget uses PageObjectId-based data-testids,
    // but several of the targets (MAIN_PANEL, INPUT, INPUT_SEND) live behind
    // nested shadow-root boundaries from Carbon's `cds-button` / `cds-layer`
    // / `cds-aichat-input-send-control` etc. `deepQuerySelector` walks every
    // shadow root; a plain `shadowRoot.querySelector` only sees the
    // outermost tree.
    const mainPanel = await waitFor(
      () =>
        deepQuerySelector(
          shadowRoot,
          `[data-testid="${PageObjectId.MAIN_PANEL}"]`
        ),
      { timeout: WAIT_FOR_TIMEOUT }
    );
    expect(mainPanel).toBeTruthy();

    const inputField = await waitFor(
      () =>
        deepQuerySelector(shadowRoot, `[data-testid="${PageObjectId.INPUT}"]`),
      { timeout: WAIT_FOR_TIMEOUT }
    );
    expect(inputField).toBeTruthy();

    const sendButton = await waitFor(
      () =>
        deepQuerySelector(
          shadowRoot,
          `[data-testid="${PageObjectId.INPUT_SEND}"]`
        ),
      { timeout: WAIT_FOR_TIMEOUT }
    );
    expect(sendButton).toBeTruthy();

    expect(container.firstChild).toMatchSnapshot();
  });

  it('should render slotted content', async () => {
    // Render custom header content via `renderWriteableElements` so we can assert that
    // slot wiring behaves the same under happy-dom as it does in browsers.
    const { container } = await renderChat(
      <Chat
        {...chatProps}
        messaging={{
          customSendMessage(_request, _requestOptions, _instance) {
            console.log('customSendMessage');
          },
        }}
        renderWriteableElements={{
          headerBottomElement: (
            <div data-testid="custom-header">Custom Header Content</div>
          ),
        }}
      />
    );

    // Slot assertions happen outside the widget's shadow DOM: Carbon copies whatever we
    // provide into light DOM slots, so we only need to make sure our authored nodes exist.
    const slotWrapper = await waitFor(() =>
      container.querySelector('[slot="headerBottomElement"]')
    );
    expect(slotWrapper).toBeInTheDocument();

    const customHeader = slotWrapper?.querySelector(
      '[data-testid="custom-header"]'
    );
    expect(customHeader).toBeInTheDocument();
    expect(customHeader).toHaveTextContent('Custom Header Content');

    expect(container.firstChild).toMatchSnapshot();
  });

  it('should render PageObjectId elements in shadow DOM', async () => {
    // Minimal render that documents how PageObjectId selectors map to real DOM
    // elements inside the chat's shadow trees.
    const { container } = await renderChat(
      <Chat
        {...chatProps}
        messaging={{
          customSendMessage(_request, _requestOptions, instance) {
            instance.messaging.addMessage({
              output: {
                generic: [
                  {
                    response_type: MessageResponseTypes.TEXT,
                    text: 'Test message',
                  },
                ],
              },
            });
          },
        }}
      />
    );

    const customElement = await waitForChatElement(container);

    // `Chat` renders `<cds-aichat>`, whose shadow root holds
    // `<cds-aichat-container>`; the chat lives in that element's own shadow
    // root. The main panel sits deeper still, behind `cds-layer` and the
    // chat's sub-components, so `deepQuerySelector` walks every boundary.
    const shadowRoot = await waitForOpenChat(customElement);
    expect(
      shadowRoot.querySelector(`[data-testid="${PageObjectId.CHAT_WIDGET}"]`)
    ).toBeTruthy();
    expect(
      deepQuerySelector(
        shadowRoot,
        `[data-testid="${PageObjectId.MAIN_PANEL}"]`
      )
    ).toBeTruthy();

    expect(container.firstChild).toMatchSnapshot();
  });

  it(
    'should render a user-defined response type',
    async () => {
      // A real prompt change and send-button click must reach customSendMessage.
      const CUSTOM_TYPE = 'my-custom-response';

      const requests: string[] = [];

      const { container } = await renderChat(
        <Chat
          {...chatProps}
          messaging={{
            customSendMessage(request, _requestOptions, instance) {
              requests.push(request.input.text);
              if (!request.input.text) {
                return;
              }
              instance.messaging.addMessage({
                output: {
                  generic: [
                    {
                      response_type: MessageResponseTypes.USER_DEFINED,
                      user_defined: {
                        user_defined_type: CUSTOM_TYPE,
                        text: 'Custom response content',
                      },
                    },
                  ],
                },
              });
            },
          }}
          renderUserDefinedResponse={(state) => {
            const item = state.messageItem as any;
            if (item?.user_defined?.user_defined_type !== CUSTOM_TYPE) {
              return null;
            }
            return (
              <div data-testid="custom-response">{item.user_defined.text}</div>
            );
          }}
        />
      );

      const customElement = await waitForChatElement(container);

      const shadowRoot = await waitForOpenChat(customElement);
      await waitFor(() => expect(requests).toEqual(['']), {
        timeout: WAIT_FOR_TIMEOUT,
      });
      expect(
        customElement.querySelector('[data-testid="custom-response"]')
      ).toBeNull();
      await sendUserMessage(shadowRoot, 'Hello');
      await waitFor(() => expect(requests).toEqual(['', 'Hello']), {
        timeout: WAIT_FOR_TIMEOUT,
      });

      // The rendered output is portaled into the light DOM of <cds-aichat>,
      // not a shadow root — query from customElement, not shadowRoot.
      await waitFor(
        () => {
          const customResponse = customElement.querySelector(
            '[data-testid="custom-response"]'
          );
          expect(customResponse).toBeTruthy();
          expect(customResponse).toHaveTextContent('Custom response content');
        },
        { timeout: WAIT_FOR_TIMEOUT }
      );
    },
    TEST_TIMEOUT
  );
});
