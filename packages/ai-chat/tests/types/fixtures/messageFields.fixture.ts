/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Compiled under `strict: true` by sdkTypes.test.ts and never run. Requests and responses carry
 * fields they don't declare, typed `unknown`, and the thread fields are no longer declared.
 * `isMessageRequest` and `isMessageResponse` narrow a message in both branches, where `in` no
 * longer does. Response items stay strict, and a response can't carry `input` (nor a request
 * `output`).
 */

import {
  isMessageRequest,
  isMessageResponse,
  MessageResponseTypes,
  MessageState,
  type ChatInstance,
  type HistoryItem,
  type Message,
  type MessageRequest,
  type MessageResponse,
} from '../../../src/aiChatEntry';

const output: MessageResponse['output'] = {
  generic: [{ response_type: MessageResponseTypes.TEXT, text: 'Hello' }],
};

/** Undeclared fields, snake_case and camelCase, pass to every entry point. */
export async function passOwnFields(instance: ChatInstance) {
  await instance.messaging.send({
    input: { text: 'Hello' },
    acme_trace: 1,
    hostThread: 'thread-7',
  });
  await instance.messaging.addMessage({
    output,
    acme_trace: 1,
    hostThread: 'thread-7',
  });
  await instance.messaging.upsertMessage('r1', MessageState.COMPLETE, () => ({
    output,
    acme_trace: 1,
    hostThread: 'thread-7',
  }));
  const history: HistoryItem[] = [
    {
      message: { input: { text: 'Hi' }, acme_trace: 1, hostThread: 'thread-7' },
      time: '2026-01-01T00:00:00.000Z',
    },
    {
      message: { output, acme_trace: 2, hostThread: 'thread-7' },
      time: '2026-01-01T00:00:01.000Z',
    },
  ];
  await instance.messaging.insertHistory(history);
}

/** An undeclared field reads as `unknown`, and `typeof` narrows it with no cast. */
export function readOwnField(message: Readonly<MessageResponse>): number {
  // @ts-expect-error An undeclared field is unknown until you narrow it.
  const unnarrowed: number = message.acme_trace;
  const trace = message.acme_trace;
  return typeof trace === 'number' ? trace : unnarrowed;
}

/** A former thread field is no longer declared, so it narrows like any field of your own. */
export function hostThreadOf(message: Readonly<Message>): string | undefined {
  // @ts-expect-error thread_id is no longer declared, so it reads as unknown.
  const declared: string | undefined = message.thread_id;
  return typeof message.thread_id === 'string' ? message.thread_id : declared;
}

/** Response items stay strict: an undeclared key in an item literal fails. */
export const strictItem: MessageResponse = {
  output: {
    generic: [
      {
        response_type: MessageResponseTypes.TEXT,
        text: 'Hello',
        // @ts-expect-error Response items don't accept undeclared keys.
        extra: 1,
      },
    ],
  },
};

/** A response can't carry `input`, and a request can't carry `output`. */
export const responseWithInput: MessageResponse = {
  output,
  // @ts-expect-error `input` is reserved on a response.
  input: { text: 'Hello' },
};

export const requestWithOutput: MessageRequest = {
  input: { text: 'Hello' },
  // @ts-expect-error `output` is reserved on a request.
  output,
};

/** The request guard narrows both branches, for a mutable and a readonly message. */
export function textOf(message: Message): string {
  if (isMessageRequest(message)) {
    return 'event' in message.input
      ? message.input.event.name
      : (message.input.text ?? '');
  }
  return message.output.generic?.[0]?.response_type ?? '';
}

export function readonlyTextOf(message: Readonly<Message>): string {
  if (isMessageRequest(message)) {
    return 'event' in message.input
      ? message.input.event.name
      : (message.input.text ?? '');
  }
  // The watch-messages example's fall-through line.
  return message.output.generic?.[0]?.response_type ?? '';
}

/** The response guard narrows both branches too, event requests included. */
export function itemCountOf(message: Readonly<Message>): number {
  if (isMessageResponse(message)) {
    return message.output.generic?.length ?? 0;
  }
  return 'event' in message.input ? 0 : (message.input.text?.length ?? 0);
}

/** On a mutable message, the response guard narrows both branches and still allows writes. */
export function markFirstItem(message: Message): string {
  if (isMessageResponse(message)) {
    message.output = { generic: message.output.generic?.slice(0, 1) };
    return message.output.generic?.[0]?.response_type ?? '';
  }
  return 'event' in message.input
    ? message.input.event.name
    : (message.input.text ?? '');
}

/** Each guard narrows an `unknown` value, such as parsed JSON. */
export function fromJSON(value: unknown): string {
  if (isMessageResponse(value)) {
    return String(value.output.generic?.length);
  }
  if (isMessageRequest(value)) {
    return value.input.message_type ?? '';
  }
  return '';
}

/** Each guard works as an array filter on the chat's state. */
export function messageKinds(instance: ChatInstance): (string | undefined)[] {
  const { messages } = instance.state.get();
  return [
    ...messages
      .filter(isMessageRequest)
      .map((message) => message.input.message_type),
    ...messages
      .filter(isMessageResponse)
      .map((message) => message.output.generic?.[0]?.response_type),
  ];
}

/** `'input' in message` no longer narrows a message: a response stays in the branch. */
export function inNarrowing(
  message: Readonly<Message>
): Readonly<MessageRequest> | undefined {
  if ('input' in message) {
    // @ts-expect-error The branch can still hold a response, which declares `input` as reserved.
    const request: Readonly<MessageRequest> = message;
    return request;
  }
  return undefined;
}

/** A type that extends MessageResponse, or a type alias, still passes; a standalone interface doesn't. */
interface ExtendedReply extends MessageResponse {
  traceId: number;
}

type AliasReply = { output: MessageResponse['output']; trace: string };

interface StandaloneReply {
  output: MessageResponse['output'];
  trace: string;
}

export async function addHostTypes(
  instance: ChatInstance,
  extended: ExtendedReply,
  alias: AliasReply,
  standalone: StandaloneReply
) {
  await instance.messaging.addMessage(extended);
  await instance.messaging.addMessage(alias);
  // @ts-expect-error A standalone interface has no index signature.
  await instance.messaging.addMessage(standalone);
}

/** A class that implements MessageResponse declares the index signature itself. */
// @ts-expect-error A class without an index signature doesn't implement MessageResponse.
export class ClassReply implements MessageResponse {
  output = output;
}

export class IndexedClassReply implements MessageResponse {
  [key: string]: unknown;
  output = output;
}

/** `Omit` loses the declared field types; `Pick` keeps them. */
export function omittedID(
  omitted: Omit<MessageRequest, 'input'>,
  picked: Pick<MessageRequest, 'id'>
): string | undefined {
  // @ts-expect-error Omit maps over the index signature, so every field reads as unknown.
  const id: string | undefined = omitted.id;
  return picked.id ?? id;
}

/** `keyof` widens to every string. */
export const anyKey: keyof MessageRequest = 'acme_trace';

/** A misspelled field compiles as a field of your own. */
export const misspelled: MessageRequest = {
  input: { text: 'Hi' },
  histroy: {},
};
