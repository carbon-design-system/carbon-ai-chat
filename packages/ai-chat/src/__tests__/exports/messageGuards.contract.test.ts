/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The message guards, as a host calls them on its own values: messages it
 * built, and values it parsed from JSON. Both entries export the same pair.
 * Their narrowing is proved in `tests/types/fixtures/messageFields.fixture.ts`.
 *
 * This file mounts no chat, so it doesn't call `contractSetup()`.
 */

import * as aiChatEntry from '../../aiChatEntry';
import * as serverEntry from '../../serverEntry';
import {
  MessageInputType,
  MessageResponseTypes,
  type EventInput,
  type MessageRequest,
  type MessageResponse,
} from '../../aiChatEntry';

type Guards = Pick<
  typeof serverEntry,
  'isMessageRequest' | 'isMessageResponse'
>;

const ENTRIES: [string, Guards][] = [
  ['aiChatEntry', aiChatEntry],
  ['serverEntry', serverEntry],
];

const textRequest: MessageRequest = {
  id: 'q1',
  input: { text: 'Hello', message_type: MessageInputType.TEXT },
};

const eventRequest: MessageRequest<EventInput> = {
  id: 'q2',
  input: { message_type: MessageInputType.EVENT, event: { name: 'opened' } },
};

const response: MessageResponse = {
  id: 'r1',
  output: {
    generic: [{ response_type: MessageResponseTypes.TEXT, text: 'Hi' }],
  },
};

/** Values that are neither: missing, the wrong type, or the wrong shape. */
const NEITHER: [string, unknown][] = [
  ['null', null],
  ['undefined', undefined],
  ['a string', 'hello'],
  ['an empty object', {}],
  ['an array', []],
  ['input that is a string', { input: 'hello' }],
  ['output that is null', { output: null }],
];

// @covers export.aiChatEntry.isMessageRequest export.serverEntry.isMessageRequest
// @covers export.aiChatEntry.isMessageResponse export.serverEntry.isMessageResponse
describe.each(ENTRIES)('message guards from %s', (_name, guards) => {
  const { isMessageRequest, isMessageResponse } = guards;

  it('calls a text request and an event request a request, and neither a response', () => {
    for (const request of [textRequest, eventRequest]) {
      expect(isMessageRequest(request)).toBe(true);
      expect(isMessageResponse(request)).toBe(false);
    }
  });

  it('calls a response a response, and not a request', () => {
    expect(isMessageResponse(response)).toBe(true);
    expect(isMessageRequest(response)).toBe(false);
  });

  it('keeps its answer for a message with fields of your own', () => {
    const withOwnFields = { acme_trace: 1, thread_id: 'mine' };
    expect(isMessageRequest({ ...textRequest, ...withOwnFields })).toBe(true);
    expect(isMessageResponse({ ...response, ...withOwnFields })).toBe(true);
  });

  it('reads a request and a response parsed from JSON', () => {
    const [request, reply] = JSON.parse(
      JSON.stringify([textRequest, response])
    ) as unknown[];
    expect(isMessageRequest(request)).toBe(true);
    expect(isMessageResponse(reply)).toBe(true);
  });

  it('calls a value with both input and output a request, as the chat does', () => {
    const both: unknown = { input: { text: 'Hello' }, output: { generic: [] } };
    expect(isMessageRequest(both)).toBe(true);
    expect(isMessageResponse(both)).toBe(false);
  });

  it.each(NEITHER)('calls %s neither', (_label, value) => {
    expect(isMessageRequest(value)).toBe(false);
    expect(isMessageResponse(value)).toBe(false);
  });
});
