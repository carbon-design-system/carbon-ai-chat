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
 * with no server. It saves each message it sends or adds to the transcript
 * `messaging.customLoadHistory` returns after a reload. A real back end
 * usually keeps the transcript itself.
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
  type MessageResponse,
  MessageResponseTypes,
} from '@carbon/ai-chat';

import { saveToTranscript } from './savedChatState';

const WELCOME_TEXT =
  'Reload the page. The disclaimer, the open or closed window, and this conversation stay as you left them, because the page saved the chat state and the messages and passed them back.';

function addText(instance: ChatInstance, text: string) {
  const response: MessageResponse = {
    id: crypto.randomUUID(),
    output: {
      generic: [{ response_type: MessageResponseTypes.TEXT, text }],
    },
  };
  saveToTranscript(response);
  instance.messaging.addMessage(response);
}

// Replace with a real implementation that calls your back end.
async function customSendMessage(
  request: MessageRequest,
  _requestOptions: CustomSendMessageOptions,
  instance: ChatInstance
) {
  // A silent request, such as the welcome, doesn't show, so it isn't saved.
  if (!request.history?.silent) {
    saveToTranscript(request);
  }
  // The chat sends an empty request as the welcome when a conversation starts.
  if (request.input.text === '') {
    addText(instance, WELCOME_TEXT);
  } else {
    addText(instance, `You said: ${request.input.text}`);
  }
}

export { customSendMessage };
