/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Mock messaging backend for the Angular example.
 *
 * Demonstrates: a `customSendMessage` that answers on the client, with
 * values and types imported from the prefixed build.
 *
 * APIs exercised:
 *   - `ChatUIInstance.messaging.addMessage`
 *   - `MessageResponseTypes.TEXT`
 *
 * Start reading at: the `customSendMessage` export.
 */

// Import from the generated entry, not from `@carbon/ai-chat`. The package
// entry loads the default build, which registers Carbon's `cds-*` elements
// and brings back the clash with `carbon-components-angular`.
import {
  type ChatUIInstance,
  type CustomSendMessageOptions,
  type MessageRequest,
  MessageResponseTypes,
} from '../vendor/ai-chat-acme/ai-chat/aiChatEntry.js';

const WELCOME_TEXT =
  'This chat runs under the acme prefix, beside carbon-components-angular. Send a message to get a reply from the mock backend.';

async function customSendMessage(
  request: MessageRequest,
  _requestOptions: CustomSendMessageOptions,
  instance: ChatUIInstance
) {
  // The chat sends an empty request when it first opens, to ask for a
  // welcome message.
  const text =
    request.input.text === ''
      ? WELCOME_TEXT
      : `You said: ${request.input.text}`;
  await instance.messaging.addMessage({
    output: {
      generic: [{ response_type: MessageResponseTypes.TEXT, text }],
    },
  });
}

export { customSendMessage };
