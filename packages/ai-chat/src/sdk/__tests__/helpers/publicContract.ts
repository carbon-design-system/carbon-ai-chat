/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  createChatSDK,
  type ChatSDKConfig,
  type ChatSDKHandle,
  type ChatState,
} from '../../index';
import {
  ErrorType,
  type ServiceDesk,
  type ServiceDeskCallback,
} from '../../../types/config/ServiceDeskConfig';
import type { LanguagePack } from '../../../types/config/LanguagePack';
import { BusEventType } from '../../../types/events/eventBusTypes';
import {
  MessageResponseTypes,
  type MessageResponse,
  type TextItem,
} from '../../../types/messaging/Messages';

export const FIXED_TIMESTAMP = 1700000000000;
let namespaceSequence = 0;

export async function withSDK(
  run: (handle: ChatSDKHandle) => Promise<void>,
  customSendMessage: NonNullable<
    ChatSDKConfig['messaging']
  >['customSendMessage'] = () => undefined,
  config: Omit<ChatSDKConfig, 'namespace' | 'messaging'> = {}
): Promise<void> {
  const handle = await createChatSDK({
    ...config,
    namespace: `sdk-public-contract-${++namespaceSequence}`,
    messaging: { skipWelcome: true, customSendMessage },
  });
  try {
    await run(handle);
  } finally {
    // These scenarios await every operation and use finite host callbacks.
    // destroy starts shutdown; its void return is not a shutdown barrier.
    handle.destroy();
  }
}

export function textResponse(
  id: string | undefined,
  text: string
): MessageResponse {
  return {
    ...(id === undefined ? {} : { id }),
    history: { timestamp: FIXED_TIMESTAMP },
    output: { generic: [{ response_type: MessageResponseTypes.TEXT, text }] },
  };
}

export function userDefinedResponse(id: string): MessageResponse {
  return {
    id,
    history: { timestamp: FIXED_TIMESTAMP },
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.USER_DEFINED,
          user_defined: { value: 'before' },
        },
      ],
    },
  };
}

export function storedResponse(state: ChatState, id: string): MessageResponse {
  return state.messages.find((message) => message.id === id) as MessageResponse;
}

export function texts(message: MessageResponse): string[] {
  return message.output.generic
    .filter((item) => item.response_type === MessageResponseTypes.TEXT)
    .map((item) => (item as TextItem).text);
}

/**
 * Checks that the chat wrote nothing into the transcript: every response in
 * `messages` is one the host gave, by ID, and no item is a note.
 */
export function expectHostResponsesOnly(
  handle: { state: { get: () => ChatState } },
  hostIDs: readonly string[]
) {
  const { messages, messageItems } = handle.state.get();
  const responseIDs = messages
    .filter((message) => 'output' in message)
    .map((message) => message.id);
  expect(responseIDs.filter((id) => !hostIDs.includes(id))).toEqual([]);
  expect((messageItems ?? []).filter((item) => item.kind === 'system')).toEqual(
    []
  );
}

/** The text a status-note scenario's desk reports with a connecting error. */
export const NOTE_DESK_TEXT = 'Note desk is down';

/** The words the prebuilt chat's status-note scenarios set through `strings`. */
export const NOTE_STRINGS: Partial<LanguagePack> = {
  agent_assistantReturned: 'Note assistant is back',
  errors_connectingToHumanAgent: 'Note chat cannot connect',
  errors_noHumanAgentsJoined: 'Note nobody joined',
};

/** What both kinds of chat give a status-note scenario. */
export interface AgentNoteChat {
  serviceDesk: {
    startConversation: () => Promise<unknown>;
    endConversation: () => Promise<unknown>;
  };
  on: (handlers: {
    type: BusEventType.HUMAN_AGENT_PRE_START_CHAT;
    handler: () => unknown;
  }) => unknown;
}

/** One row of the human-agent status-note table, run against both kinds of chat. */
export interface AgentNoteScenario {
  /** The note, as the table names it. */
  note: string;
  /** Desk methods the row needs. Each desk can reconnect unless the row says otherwise. */
  desk?: Partial<ServiceDesk>;
  /** `serviceDesk.agentJoinTimeoutSeconds`, for the row that needs it. */
  agentJoinTimeoutSeconds?: number;
  /** Runs the row. `callback` reads the desk's callback once the desk exists. */
  drive: (
    chat: AgentNoteChat,
    callback: () => ServiceDeskCallback
  ) => Promise<void>;
  /** How long to wait after `drive` for a note the chat adds on a delay. */
  settleMs?: number;
  /** What the prebuilt chat adds, in order, as {@link noteMarks} reads it. */
  prebuilt: string[];
}

/** A start that fails rejects; the row reads what the chat adds. */
async function startAndFail(chat: AgentNoteChat) {
  await chat.serviceDesk.startConversation().catch((): void => undefined);
}

/**
 * The human-agent status notes. The prebuilt chat adds each row's `prebuilt`
 * items; a chat created with `createChatSDK` adds none of them.
 */
export const AGENT_NOTE_SCENARIOS: AgentNoteScenario[] = [
  {
    note: "Can't connect: the desk reports a connecting error with its own text",
    drive: async (chat, callback) => {
      await chat.serviceDesk.startConversation();
      await callback().setErrorStatus({
        type: ErrorType.CONNECTING,
        messageToUser: NOTE_DESK_TEXT,
      });
    },
    prebuilt: [`inline_error: ${NOTE_DESK_TEXT}`],
  },
  {
    note: "Can't connect: the desk reports a connecting error",
    drive: async (chat, callback) => {
      await chat.serviceDesk.startConversation();
      await callback().setErrorStatus({ type: ErrorType.CONNECTING });
    },
    prebuilt: [`inline_error: ${NOTE_STRINGS.errors_connectingToHumanAgent}`],
  },
  {
    note: "Can't connect: the desk's startChat throws",
    desk: {
      startChat: () => Promise.reject(new Error('Note desk startChat failure')),
    },
    drive: startAndFail,
    prebuilt: [`inline_error: ${NOTE_STRINGS.errors_connectingToHumanAgent}`],
  },
  {
    note: "Can't connect: a pre:startChat handler throws",
    drive: async (chat) => {
      chat.on({
        type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
        handler: () => {
          throw new Error('Note pre:startChat failure');
        },
      });
      await startAndFail(chat);
    },
    prebuilt: [`inline_error: ${NOTE_STRINGS.errors_connectingToHumanAgent}`],
  },
  {
    note: 'No agent joined',
    agentJoinTimeoutSeconds: 1,
    drive: async (chat) => {
      await chat.serviceDesk.startConversation();
    },
    settleMs: 1500,
    prebuilt: [`inline_error: ${NOTE_STRINGS.errors_noHumanAgentsJoined}`],
  },
];
