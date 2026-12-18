/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Shadow-DOM-aware test helpers for the happy-dom Jest harness. Consumers
 * use renderChat / waitForChatElement / waitForOpenChat / sendUserMessage
 * to reach the chat's controls and drive its input, with each helper
 * bridging React's act(), Lit's updateComplete, and PageObjectId-based
 * queries inside the chat's shadow roots. Centralised so individual tests
 * stay focused on the runner-level assertion.
 */

import type { ReactElement } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { PageObjectId } from '@carbon/ai-chat';
import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';
import type PromptLineElement from '@carbon/ai-chat-components/es/components/aichat-prompt-line/aichat-prompt-line.js';
import { WAIT_FOR_TIMEOUT } from './constants';

export async function renderChat(
  ui: ReactElement
): Promise<ReturnType<typeof render>> {
  const result = render(ui);
  await waitForChatElement(result.container);
  return result;
}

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
  // Lit's `updateComplete` resolves once the element finishes its current
  // render cycle; without awaiting it the shadow root can be present but
  // its children may not yet be in place.
  if (typeof (chatElement as any).updateComplete !== 'undefined') {
    await (chatElement as any).updateComplete;
  }
  return waitFor(
    () => {
      const shadowRoot = getChatShadowRoot(chatElement);
      // The main panel lives behind further shadow boundaries — Carbon
      // `cds-layer` and the chat's own sub-components each open their own
      // shadow root. `deepQuerySelector` walks every one; a plain
      // `shadowRoot.querySelector` would only see the outermost tree.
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
  // ProseMirror needs selection APIs the DOM shim lacks. Its public setContent
  // method emits the real change event, then the send button exercises React's callback.
  const input = await waitFor(
    () => {
      // INPUT (the editor div) and INPUT_SEND (a `cds-button` inside the
      // send-control's shadow root) both live behind shadow-root boundaries
      // — `deepQuerySelector` walks every one. See `waitForOpenChat` for the
      // same pattern.
      const field = deepQuerySelector(
        shadowRoot,
        `[data-testid="${PageObjectId.INPUT}"]`
      ) as HTMLElement | null;
      if (!field) {
        throw new Error('Input not ready');
      }
      return field;
    },
    { timeout: WAIT_FOR_TIMEOUT }
  );

  const promptLine = input.closest<PromptLineElement>('cds-aichat-prompt-line');
  if (typeof promptLine?.setContent !== 'function') {
    throw new Error('Prompt-line `setContent` not available');
  }
  await act(async () => {
    promptLine.setContent(text);
    await promptLine.updateComplete;
    if (typeof (shadowRoot.host as any).updateComplete !== 'undefined') {
      await (shadowRoot.host as any).updateComplete;
    }
  });
  const sendButton = await waitFor(
    () => {
      const button = deepQuerySelector(
        shadowRoot,
        `[data-testid="${PageObjectId.INPUT_SEND}"]`
      ) as (HTMLElement & { disabled: boolean }) | null;
      if (!button || button.disabled) {
        throw new Error('Send button is not enabled');
      }
      return button;
    },
    { timeout: WAIT_FOR_TIMEOUT }
  );
  await act(async () => {
    sendButton.click();
    if (typeof (shadowRoot.host as any).updateComplete !== 'undefined') {
      await (shadowRoot.host as any).updateComplete;
    }
  });
}
