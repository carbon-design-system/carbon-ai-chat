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
  type ChatSDKHandlers,
} from '../index';
import {
  ErrorType,
  type ServiceDesk,
  type ServiceDeskCallback,
} from '../../types/config/ServiceDeskConfig';
import {
  BusEventType,
  type BusEventHumanAgentEndChat,
} from '../../types/events/eventBusTypes';
import {
  AGENT_NOTE_SCENARIOS,
  NOTE_AGENT,
  NOTE_TRANSFER_AGENT,
  SAVED_REPLY,
  noteMarks,
  savedHistory,
  type AgentNoteScenario,
  withSDK,
} from './helpers/publicContract';

type Connection = NonNullable<
  NonNullable<ChatSDKConfig['humanAgentState']>['initialState']
>;

/** A desk the test drives through its callback, with the row's own methods. */
function noteDesk(overrides: Partial<ServiceDesk> = {}) {
  let callback: ServiceDeskCallback;
  const factory: NonNullable<ChatSDKConfig['serviceDeskFactory']> = async (
    parameters
  ) => {
    callback = parameters.callback;
    return {
      getName: () => 'SDK status note desk',
      startChat: async (): Promise<void> => undefined,
      endChat: async (): Promise<void> => undefined,
      sendMessageToAgent: async (): Promise<void> => undefined,
      reconnect: async () => true,
      ...overrides,
    };
  };
  return { factory, callback: () => callback };
}

/** What the host saw while a row ran. */
function watch(sdk: ChatSDKHandle) {
  const receives: BusEventType[] = [];
  const ends: BusEventHumanAgentEndChat[] = [];
  /** `isConnected` as each end event's handler reads it. */
  const connectedAtEnd: boolean[] = [];
  let preEnds = 0;
  let everConnecting = false;
  const handlers: ChatSDKHandlers = [
    {
      type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      handler: (): void => {
        receives.push(BusEventType.HUMAN_AGENT_PRE_RECEIVE);
      },
    },
    {
      type: BusEventType.HUMAN_AGENT_RECEIVE,
      handler: (): void => {
        receives.push(BusEventType.HUMAN_AGENT_RECEIVE);
      },
    },
    {
      type: BusEventType.HUMAN_AGENT_END_CHAT,
      handler: (event: BusEventHumanAgentEndChat): void => {
        ends.push(event);
        connectedAtEnd.push(sdk.state.get().humanAgent.isConnected);
      },
    },
    {
      type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      handler: (): void => {
        preEnds += 1;
      },
    },
  ];
  sdk.on(handlers);
  const unsubscribe = sdk.state.subscribe(() => {
    everConnecting ||= sdk.state.get().humanAgent.isConnecting;
  });
  return {
    receives,
    ends,
    connectedAtEnd,
    preEnds: () => preEnds,
    everConnecting: () => everConnecting,
    stop: () => {
      sdk.off(handlers);
      unsubscribe();
    },
  };
}

type Watched = ReturnType<typeof watch>;

const endedWith = (requestCancelled: boolean, endedByHumanAgent = false) => [
  {
    type: BusEventType.HUMAN_AGENT_END_CHAT,
    endedByHumanAgent,
    requestCancelled,
  },
];

const failedToConnect = (sdk: ChatSDKHandle, seen: Watched) => {
  expect(sdk.state.get().humanAgent).toMatchObject({
    isConnecting: false,
    isConnected: false,
  });
  expect(seen.ends).toEqual(endedWith(true));
};

/** Each row's signal: the fact the note reported, as a composed chat reads it. */
const SIGNALS: Record<string, (sdk: ChatSDKHandle, seen: Watched) => void> = {
  'Agent joined': (sdk) => {
    expect(sdk.state.get().humanAgent).toMatchObject({
      isConnected: true,
      responseUserProfile: NOTE_AGENT,
    });
  },
  'Reload warning': (sdk) => {
    expect(sdk.state.get().humanAgent.isConnected).toBe(true);
  },
  Transfer: (sdk) => {
    expect(sdk.state.get().humanAgent).toMatchObject({
      isConnected: true,
      isTransferring: true,
      responseUserProfile: NOTE_TRANSFER_AGENT,
    });
  },
  'Transfer, no agent named': (sdk) => {
    expect(sdk.state.get().humanAgent).toMatchObject({
      isConnected: true,
      isTransferring: true,
      responseUserProfile: NOTE_AGENT,
    });
  },
  "A transfer that can't connect": (sdk, seen) => {
    expect(sdk.state.get().humanAgent).toMatchObject({
      isConnected: false,
      isTransferring: false,
      responseUserProfile: null,
    });
    expect(seen.ends).toEqual(endedWith(false));
    expect(seen.connectedAtEnd).toEqual([false]);
    expect(seen.preEnds()).toBe(0);
  },
  'Agent left': (sdk) => {
    expect(sdk.state.get().humanAgent).toMatchObject({
      isConnected: true,
      responseUserProfile: null,
    });
  },
  'Chat ended': (sdk, seen) => {
    expect(sdk.state.get().humanAgent.isConnected).toBe(false);
    expect(seen.ends).toEqual(endedWith(false, true));
  },
  'Assistant returned': (sdk, seen) => {
    expect(sdk.state.get().humanAgent.isConnected).toBe(false);
    expect(seen.ends).toEqual(endedWith(false));
  },
  'Screen share': (sdk) => {
    expect(sdk.state.get().humanAgent.isScreenSharing).toBe(false);
  },
  'Disconnected and reconnected': (sdk) => {
    expect(sdk.state.get().isReadonly).toBe(false);
  },
  "Can't connect: the desk reports a connecting error with its own text":
    failedToConnect,
  "Can't connect: the desk reports a connecting error": failedToConnect,
  "Can't connect: the desk's startChat throws": failedToConnect,
  "Can't connect: a pre:startChat handler throws": (sdk, seen) => {
    expect(seen.everConnecting()).toBe(false);
    expect(sdk.state.get().humanAgent.isConnected).toBe(false);
    expect(seen.ends).toEqual(endedWith(false));
  },
  'No agent joined': failedToConnect,
};

/** Runs one row against a chat created with `createChatSDK`. */
async function runRow(
  row: AgentNoteScenario,
  check: (sdk: ChatSDKHandle, seen: Watched) => void
) {
  const desk = noteDesk(row.desk);
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await withSDK(
      async (sdk) => {
        const seen = watch(sdk);
        try {
          await row.drive(sdk, desk.callback);
          if (row.settleMs) {
            await new Promise((resolve) => {
              setTimeout(resolve, row.settleMs);
            });
          }
          check(sdk, seen);
        } finally {
          seen.stop();
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      {
        serviceDeskFactory: desk.factory,
        ...(row.agentJoinTimeoutSeconds && {
          serviceDesk: { agentJoinTimeoutSeconds: row.agentJoinTimeoutSeconds },
        }),
      }
    );
  } finally {
    error.mockRestore();
  }
}

describe('SDK human-agent status notes', () => {
  it('has a signal for every row', () => {
    expect(Object.keys(SIGNALS)).toEqual(
      AGENT_NOTE_SCENARIOS.map(({ note }) => note)
    );
  });

  it.each(AGENT_NOTE_SCENARIOS.map((row) => [row.note, row] as const))(
    '%s: adds no message and fires no receive event, and the host still learns the fact',
    async (note, row) => {
      await runRow(row, (sdk, seen) => {
        // No assistant answers here and the user sends nothing, so any
        // message would be one the chat wrote.
        expect(sdk.state.get().messages).toEqual([]);
        expect(seen.receives).toEqual([]);
        SIGNALS[note](sdk, seen);
      });
    }
  );

  it('publishes a lost desk connection as read-only state, with no note', async () => {
    const desk = noteDesk();
    await withSDK(
      async (sdk) => {
        try {
          await sdk.serviceDesk.startConversation();
          await desk.callback().agentJoined(NOTE_AGENT);
          await desk.callback().setErrorStatus({
            type: ErrorType.DISCONNECTED,
            isDisconnected: true,
          });
          expect(sdk.state.get().isReadonly).toBe(true);
          expect(sdk.state.get().messages).toEqual([]);
        } finally {
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      { serviceDeskFactory: desk.factory }
    );
  });

  it('adds no end note when a saved agent chat fails to reconnect, and reads as disconnected', async () => {
    const saved: Connection[] = [];
    const first = noteDesk();
    await withSDK(
      async (sdk) => {
        await sdk.serviceDesk.startConversation();
        await first.callback().agentJoined(NOTE_AGENT);
      },
      () => undefined,
      {
        serviceDeskFactory: first.factory,
        humanAgentState: {
          onStateChange: (state) => {
            saved.push(state);
          },
        },
      }
    );
    const connection = saved[saved.length - 1];
    expect(connection).toMatchObject({ isConnected: true });
    expect(connection.isSuspended).toBeFalsy();

    const restored = noteDesk({ reconnect: async () => false });
    const sdk = await createChatSDK({
      namespace: 'sdk-status-note-reconnect',
      serviceDeskFactory: restored.factory,
      humanAgentState: { initialState: connection },
      messaging: {
        skipWelcome: true,
        // Returned history is what lets a chat add its end notes.
        customLoadHistory: savedHistory,
      },
    });
    const seen = watch(sdk);
    try {
      await vi.waitFor(() =>
        expect(sdk.state.get().humanAgent.isConnected).toBe(false)
      );
      // The chat adds the assistant-returned text with no delay here.
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
      expect(noteMarks(sdk.state.get().messages)).toEqual([
        `text: ${SAVED_REPLY}`,
      ]);
      expect(seen.receives).toEqual([]);
      expect(seen.ends).toEqual([]);
    } finally {
      seen.stop();
      sdk.destroy();
    }
  });
});
