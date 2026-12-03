/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type {
  EventInput,
  Message,
  MessageInput,
  MessageRequest,
  MessageResponse,
} from './Messages';

/** A value with properties, which a message has to be. */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Tells you whether a message is a {@link MessageRequest}: a message the user or your code sent. It's true when
 * the message has an `input` object. A message that has both `input` and `output` counts as a request, as it does
 * in the chat. Use it in place of `'input' in message`, which doesn't narrow a {@link Message}: both types declare
 * `input`, one of them as reserved.
 *
 * It narrows in both branches: inside the `if`, `input` is typed; in the `else`, the message is a
 * {@link MessageResponse}. It also accepts a value of unknown type, such as parsed JSON.
 *
 * @category Messaging
 *
 * @example Read the text of each request in the chat
 * ```ts
 * import { isMessageRequest, type ChatInstance } from '@carbon/ai-chat';
 *
 * function requestTexts(instance: ChatInstance): string[] {
 *   return instance.state
 *     .get()
 *     .messages.filter(isMessageRequest)
 *     .map((message) =>
 *       'text' in message.input ? (message.input.text ?? '') : 'Chat event'
 *     );
 * }
 * ```
 */
function isMessageRequest(
  message: Readonly<Message>
): message is Readonly<
  MessageRequest<MessageInput> | MessageRequest<EventInput>
>;
function isMessageRequest(
  message: unknown
): message is Readonly<
  MessageRequest<MessageInput> | MessageRequest<EventInput>
>;
function isMessageRequest(message: unknown): boolean {
  return isObject(message) && isObject(message.input);
}

/**
 * Tells you whether a message is a {@link MessageResponse}: a message from the assistant, a human agent, or the
 * chat. It's true when the message has an `output` object and no `input`. Use it in place of
 * `'output' in message`, which doesn't narrow a {@link Message}: both types declare `output`, one of them as
 * reserved.
 *
 * It narrows in both branches: inside the `if`, `output` is typed; in the `else`, the message is a
 * {@link MessageRequest}. It also accepts a value of unknown type, such as parsed JSON.
 *
 * @category Messaging
 *
 * @example Count the items in each response the chat holds
 * ```ts
 * import { isMessageResponse, type ChatInstance } from '@carbon/ai-chat';
 *
 * function itemCounts(instance: ChatInstance): number[] {
 *   return instance.state
 *     .get()
 *     .messages.filter(isMessageResponse)
 *     .map((message) => message.output.generic?.length ?? 0);
 * }
 * ```
 */
function isMessageResponse(
  message: Readonly<Message>
): message is Readonly<MessageResponse>;
function isMessageResponse(
  message: unknown
): message is Readonly<MessageResponse>;
function isMessageResponse(message: unknown): boolean {
  return (
    isObject(message) && isObject(message.output) && message.input === undefined
  );
}

export { isMessageRequest, isMessageResponse };
