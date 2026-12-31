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
  HumanAgentMessageType,
  MessageResponseTypes,
  UserType,
  type GenericItem,
  type Message,
  type MessageResponse,
  type ResponseUserProfile,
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

/** The agent who joins in the status-note scenarios. */
export const NOTE_AGENT: ResponseUserProfile = {
  id: 'note-agent',
  nickname: 'Noor',
  user_type: UserType.HUMAN,
};

/** The agent a status-note scenario transfers to. */
export const NOTE_TRANSFER_AGENT: ResponseUserProfile = {
  id: 'note-transfer-agent',
  nickname: 'Tariq',
  user_type: UserType.HUMAN,
};

/** The text a status-note scenario's desk reports with a connecting error. */
export const NOTE_DESK_TEXT = 'Note desk is down';

/** The words the prebuilt chat's status-note scenarios set through `strings`. */
export const NOTE_STRINGS: Partial<LanguagePack> = {
  agent_assistantReturned: 'Note assistant is back',
  errors_connectingToHumanAgent: 'Note chat cannot connect',
  errors_noHumanAgentsJoined: 'Note nobody joined',
};

/** The text of the one response {@link savedHistory} returns. */
export const SAVED_REPLY = 'Saved reply';

/**
 * A `customLoadHistory` result with one saved response. A chat adds its end
 * notes after a failed reconnect only when the load returns some history.
 */
export const savedHistory = async () => [
  {
    message: textResponse('saved-reply', SAVED_REPLY),
    time: '2026-01-01T00:00:00.000Z',
  },
];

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

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

async function joinAgent(
  chat: AgentNoteChat,
  callback: () => ServiceDeskCallback
) {
  await chat.serviceDesk.startConversation();
  await callback().agentJoined(NOTE_AGENT);
}

/** A start that fails rejects; the row reads what the chat adds. */
async function startAndFail(chat: AgentNoteChat) {
  await chat.serviceDesk.startConversation().catch((): void => undefined);
}

const {
  HUMAN_AGENT_JOINED,
  RELOAD_WARNING,
  TRANSFER_TO_HUMAN_AGENT,
  HUMAN_AGENT_LEFT_CHAT,
  HUMAN_AGENT_ENDED_CHAT,
  CHAT_WAS_ENDED,
  SHARING_REQUESTED,
  SHARING_CANCELLED,
  DISCONNECTED,
  RECONNECTED,
} = HumanAgentMessageType;

/**
 * The human-agent status notes. The prebuilt chat adds each row's `prebuilt`
 * items; a chat created with `createChatSDK` adds none of them.
 */
export const AGENT_NOTE_SCENARIOS: AgentNoteScenario[] = [
  {
    note: 'Agent joined',
    drive: joinAgent,
    prebuilt: [HUMAN_AGENT_JOINED],
  },
  {
    note: 'Reload warning',
    desk: { reconnect: undefined },
    drive: joinAgent,
    prebuilt: [HUMAN_AGENT_JOINED, RELOAD_WARNING],
  },
  {
    note: 'Transfer',
    drive: async (chat, callback) => {
      await joinAgent(chat, callback);
      await callback().beginTransferToAnotherAgent(NOTE_TRANSFER_AGENT);
    },
    prebuilt: [HUMAN_AGENT_JOINED, TRANSFER_TO_HUMAN_AGENT],
  },
  {
    note: 'Transfer, no agent named',
    drive: async (chat, callback) => {
      await joinAgent(chat, callback);
      await callback().beginTransferToAnotherAgent();
    },
    prebuilt: [HUMAN_AGENT_JOINED, TRANSFER_TO_HUMAN_AGENT],
  },
  {
    note: "A transfer that can't connect",
    drive: async (chat, callback) => {
      await joinAgent(chat, callback);
      await callback().beginTransferToAnotherAgent(NOTE_TRANSFER_AGENT);
      await callback().setErrorStatus({ type: ErrorType.CONNECTING });
    },
    prebuilt: [
      HUMAN_AGENT_JOINED,
      TRANSFER_TO_HUMAN_AGENT,
      `inline_error: ${NOTE_STRINGS.errors_connectingToHumanAgent}`,
    ],
  },
  {
    note: 'Agent left',
    drive: async (chat, callback) => {
      await joinAgent(chat, callback);
      await callback().agentLeftChat();
    },
    prebuilt: [HUMAN_AGENT_JOINED, HUMAN_AGENT_LEFT_CHAT],
  },
  {
    note: 'Chat ended',
    drive: async (chat, callback) => {
      await joinAgent(chat, callback);
      await callback().agentEndedChat();
    },
    prebuilt: [HUMAN_AGENT_JOINED, HUMAN_AGENT_ENDED_CHAT],
  },
  {
    note: 'Assistant returned',
    drive: async (chat, callback) => {
      await joinAgent(chat, callback);
      await chat.serviceDesk.endConversation();
    },
    // The chat waits 1.5 s after the end.
    settleMs: 2000,
    prebuilt: [
      HUMAN_AGENT_JOINED,
      CHAT_WAS_ENDED,
      `text: ${NOTE_STRINGS.agent_assistantReturned}`,
    ],
  },
  {
    note: 'Screen share',
    drive: async (chat, callback) => {
      await joinAgent(chat, callback);
      const request = callback().screenShareRequest();
      // Lets the request's note land before the desk ends the request.
      await wait(50);
      await callback().screenShareEnded();
      await request;
    },
    prebuilt: [HUMAN_AGENT_JOINED, SHARING_REQUESTED, SHARING_CANCELLED],
  },
  {
    note: 'Disconnected and reconnected',
    drive: async (chat, callback) => {
      await joinAgent(chat, callback);
      await callback().setErrorStatus({
        type: ErrorType.DISCONNECTED,
        isDisconnected: true,
      });
      await callback().setErrorStatus({
        type: ErrorType.DISCONNECTED,
        isDisconnected: false,
      });
    },
    prebuilt: [HUMAN_AGENT_JOINED, DISCONNECTED, RECONNECTED],
  },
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

/**
 * What the chat wrote into the response messages: each item's
 * `agent_message_type`, or `<response_type>: <text>` for a text or inline
 * error item that has none. A human agent's own messages are left out.
 */
export function noteMarks(messages: readonly Message[]): string[] {
  return messages
    .flatMap((message) =>
      'output' in message
        ? (message as MessageResponse).output.generic
        : ([] as GenericItem[])
    )
    .filter(
      (item) =>
        item.agent_message_type !== HumanAgentMessageType.FROM_HUMAN_AGENT
    )
    .map((item) =>
      item.agent_message_type &&
      item.agent_message_type !== HumanAgentMessageType.INLINE_ERROR
        ? item.agent_message_type
        : `${item.response_type}: ${(item as TextItem).text}`
    );
}
