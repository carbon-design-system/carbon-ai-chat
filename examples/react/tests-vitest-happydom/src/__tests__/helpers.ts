/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Vitest helpers for reaching into the Carbon AI Chat shadow DOM.
 *
 * Verifies: shared scaffolding used by `Chat.test.tsx` to wait for the
 * chat to mount, reach its controls, and dispatch input events from
 * outside the chat's shadow roots. Each helper resolves `PageObjectId`
 * selectors via happy-dom.
 */

import { act, waitFor } from '@testing-library/react';
import { PageObjectId } from '@carbon/ai-chat';
import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';
import { WAIT_FOR_TIMEOUT } from './constants';

/**
 * The shadow root that holds the chat's controls. `Chat` renders
 * `<cds-aichat>`, whose shadow root holds `<cds-aichat-container>`, whose
 * own shadow root holds the chat.
 */
export function getChatShadowRoot(chatElement: Element): ShadowRoot | null {
  const inner = chatElement.shadowRoot?.querySelector('cds-aichat-container');
  return inner?.shadowRoot ?? null;
}

/** Waits until `<cds-aichat>` has rendered the chat, and returns it. */
export async function waitForChatElement(
  container: HTMLElement
): Promise<Element> {
  return waitFor(
    () => {
      const chatElement = container.querySelector('cds-aichat');
      if (
        chatElement &&
        getChatShadowRoot(chatElement)?.querySelector(
          `[data-testid="${PageObjectId.CHAT_WIDGET}"]`
        )
      ) {
        return chatElement;
      }
      throw new Error('Chat element not rendered yet');
    },
    {
      timeout: WAIT_FOR_TIMEOUT,
    }
  );
}

/**
 * Waits for the open chat's main panel and returns the shadow root that
 * holds it. The tests render the chat open by default, so there's nothing
 * to click.
 */
export async function waitForOpenChat(
  chatElement: Element
): Promise<ShadowRoot> {
  if (typeof (chatElement as any).updateComplete !== 'undefined') {
    await (chatElement as any).updateComplete;
  }
  return waitFor(
    () => {
      const shadowRoot = getChatShadowRoot(chatElement);
      if (
        shadowRoot &&
        deepQuerySelector(
          shadowRoot,
          `[data-testid="${PageObjectId.MAIN_PANEL}"]`
        )
      ) {
        return shadowRoot;
      }
      throw new Error('Main panel not rendered yet');
    },
    { timeout: WAIT_FOR_TIMEOUT }
  );
}

export async function sendUserMessage(
  shadowRoot: ShadowRoot,
  text: string
): Promise<void> {
  const input = await waitFor(
    () => {
      const field = shadowRoot.querySelector(
        `[data-testid="${PageObjectId.INPUT}"]`
      ) as HTMLElement | null;
      if (!field) {
        throw new Error('Input not ready');
      }
      return field;
    },
    { timeout: WAIT_FOR_TIMEOUT }
  );

  // The input lives inside a ProseMirror-backed web component
  // (cds-aichat-prompt-line-shell). We can't drive it via `.value =` like a native
  // <input>; instead we simulate the change event the editor emits, which
  // updates React's input state and enables the send button.
  await act(async () => {
    input.dispatchEvent(
      new CustomEvent('cds-aichat-input-change', {
        detail: { rawValue: text },
        bubbles: true,
        composed: true,
      })
    );
  });

  const sendButton = await waitFor(
    () => {
      const button = shadowRoot.querySelector(
        `[data-testid="${PageObjectId.INPUT_SEND}"]`
      ) as HTMLElement | null;
      if (!button || (button as HTMLButtonElement).disabled) {
        throw new Error('Send button not ready');
      }
      return button;
    },
    { timeout: WAIT_FOR_TIMEOUT }
  );

  await act(async () => {
    sendButton.click();
  });

  if (typeof (shadowRoot.host as any).updateComplete !== 'undefined') {
    await (shadowRoot.host as any).updateComplete;
  }
}
