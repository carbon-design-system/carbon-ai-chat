/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Title: Mock customSendMessage backend for the prompt-line-conversation-starters example.
 *
 * Demonstrates: implementing the `messaging.customSendMessage` contract by
 * echoing user input through `instance.messaging.addMessage` so the example
 * has a reachable round-trip without any real network call.
 *
 * APIs exercised:
 *   - `MessageRequest` / `CustomSendMessageOptions` / `ChatUIInstance`
 *   - `instance.messaging.addMessage`
 *   - `MessageResponseTypes.TEXT`
 *
 * Start reading at: `customSendMessage`.
 */

import {
  ChatUIInstance,
  CustomSendMessageOptions,
  MessageRequest,
  MessageResponseTypes,
} from '@carbon/ai-chat';

const WELCOME_TEXT =
  'Welcome! Select a conversation starter above the input or type your own message to get started.';

async function customSendMessage(
  request: MessageRequest,
  _requestOptions: CustomSendMessageOptions,
  instance: ChatUIInstance
) {
  const text = request.input.text?.trim();

  // An empty submission routes to a guided welcome instead of an echo.
  if (!text) {
    instance.messaging.addMessage({
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.TEXT,
            text: WELCOME_TEXT,
          },
        ],
      },
    });
    return;
  }

  // Replace with a real production implementation. This mock echoes the input
  // so the conversation-starters flow is observable end-to-end.
  instance.messaging.addMessage({
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: `Received your message: "${text}"`,
        },
      ],
    },
  });
}

export { customSendMessage };
