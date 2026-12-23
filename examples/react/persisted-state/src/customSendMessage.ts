/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Mock back end for this example.
 *
 * Demonstrates: a client-side `customSendMessage` that answers the welcome
 * request with instructions and echoes anything else, so the example runs
 * with no server.
 *
 * APIs exercised:
 *   - `ChatInstance.messaging.addMessage`
 *   - `MessageResponseTypes.TEXT`
 *
 * Start reading at: `customSendMessage()`.
 */

import {
  type ChatInstance,
  type CustomSendMessageOptions,
  type MessageRequest,
  MessageResponseTypes,
} from '@carbon/ai-chat';

const WELCOME_TEXT =
  'Reload the page. The disclaimer and the open or closed window stay as you left them, because the page saved the chat state and passed it back.';

function addText(instance: ChatInstance, text: string) {
  instance.messaging.addMessage({
    output: {
      generic: [{ response_type: MessageResponseTypes.TEXT, text }],
    },
  });
}

// Replace with a real implementation that calls your back end.
async function customSendMessage(
  request: MessageRequest,
  _requestOptions: CustomSendMessageOptions,
  instance: ChatInstance
) {
  // The chat sends an empty request as the welcome when a conversation starts.
  if (request.input.text === '') {
    addText(instance, WELCOME_TEXT);
  } else {
    addText(instance, `You said: ${request.input.text}`);
  }
}

export { customSendMessage };
