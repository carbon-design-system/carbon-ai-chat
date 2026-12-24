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
  type ServiceDeskErrorInfo,
} from '../../types/config/ServiceDeskConfig';
import {
  BusEventType,
  type BusEventHumanAgentEndChat,
} from '../../types/events/eventBusTypes';
import {
  NOTE_AGENT,
  NOTE_TRANSFER_AGENT,
  withSDK,
} from './helpers/publicContract';

type Connection = NonNullable<
  NonNullable<ChatSDKConfig['humanAgentState']>['initialState']
>;
type HumanAgent = ReturnType<ChatSDKHandle['state']['get']>['humanAgent'];

/** A desk the test drives through its callback. */
function transferDesk(overrides: Partial<ServiceDesk> = {}) {
  let callback: ServiceDeskCallback;
  let reconnects = 0;
  const factory: NonNullable<ChatSDKConfig['serviceDeskFactory']> = async (
    parameters
  ) => {
    callback = parameters.callback;
    return {
      getName: () => 'SDK transfer desk',
      startChat: async (): Promise<void> => undefined,
      endChat: async (): Promise<void> => undefined,
      sendMessageToAgent: async (): Promise<void> => undefined,
      reconnect: async () => {
        reconnects += 1;
        return true;
      },
      ...overrides,
    };
  };
  return { factory, callback: () => callback, reconnects: () => reconnects };
}

/** Every `humanAgent` value the host's subscriber sees. */
function record(sdk: ChatSDKHandle) {
  const seen: HumanAgent[] = [];
  const unsubscribe = sdk.state.subscribe(() => {
    seen.push(sdk.state.get().humanAgent);
  });
  return { seen, unsubscribe };
}

const LOST_CONNECTION: ServiceDeskErrorInfo = {
  type: ErrorType.DISCONNECTED,
  isDisconnected: true,
};

const humanAgent = (sdk: ChatSDKHandle) => sdk.state.get().humanAgent;

/** Runs `run` on a chat whose desk has joined {@link NOTE_AGENT}. */
async function withAgent(
  run: (
    sdk: ChatSDKHandle,
    callback: () => ServiceDeskCallback,
    seen: HumanAgent[]
  ) => Promise<void>,
  config: Omit<ChatSDKConfig, 'namespace' | 'messaging'> = {}
) {
  const desk = transferDesk();
  await withSDK(
    async (sdk) => {
      const { seen, unsubscribe } = record(sdk);
      try {
        await sdk.serviceDesk.startConversation();
        await desk.callback().agentJoined(NOTE_AGENT);
        await run(sdk, desk.callback, seen);
      } finally {
        unsubscribe();
        await sdk.serviceDesk.endConversation();
      }
    },
    () => undefined,
    { serviceDeskFactory: desk.factory, ...config }
  );
}

/** A connection saved during a transfer with no agent named. */
async function savedTransfer(): Promise<Connection> {
  const saved: Connection[] = [];
  let connection: Connection;
  await withAgent(
    async (sdk, callback) => {
      await callback().beginTransferToAnotherAgent();
      connection = saved[saved.length - 1];
      expect(connection).toMatchObject({
        isConnected: true,
        isTransferring: true,
      });
    },
    {
      humanAgentState: {
        onStateChange: (state) => {
          saved.push(state);
        },
      },
    }
  );
  return connection;
}

describe('SDK agent transfer', () => {
  it('a transfer that names the next agent sets the flag with that agent', async () => {
    await withAgent(async (sdk, callback, seen) => {
      const before = seen.length;
      await callback().beginTransferToAnotherAgent(NOTE_TRANSFER_AGENT);
      expect(humanAgent(sdk)).toMatchObject({
        isConnected: true,
        isTransferring: true,
        responseUserProfile: NOTE_TRANSFER_AGENT,
      });
      // No snapshot shows the next agent as a plain join.
      expect(
        seen
          .slice(before)
          .filter(
            (state) =>
              state.responseUserProfile?.id === NOTE_TRANSFER_AGENT.id &&
              !state.isTransferring
          )
      ).toEqual([]);
    });
  });

  it('a transfer with no agent named sets the flag and keeps the current agent', async () => {
    await withAgent(async (sdk, callback) => {
      await callback().beginTransferToAnotherAgent();
      expect(humanAgent(sdk)).toMatchObject({
        isConnected: true,
        isTransferring: true,
        responseUserProfile: NOTE_AGENT,
      });
    });
  });

  it('the flag survives the current agent leaving', async () => {
    await withAgent(async (sdk, callback) => {
      await callback().beginTransferToAnotherAgent();
      await callback().agentLeftChat();
      expect(humanAgent(sdk)).toMatchObject({
        isConnected: true,
        isTransferring: true,
        responseUserProfile: null,
      });
    });
  });

  it('a join with no transfer never sets the flag', async () => {
    const desk = transferDesk();
    await withSDK(
      async (sdk) => {
        const { seen, unsubscribe } = record(sdk);
        try {
          await sdk.serviceDesk.startConversation();
          await desk.callback().agentJoined(NOTE_AGENT);
          expect(seen.length).toBeGreaterThan(0);
          expect(seen.map((state) => state.isTransferring)).toEqual(
            seen.map(() => false)
          );
          expect(humanAgent(sdk)).toEqual({
            isConnected: true,
            isConnecting: false,
            isSuspended: false,
            isTransferring: false,
            responseUserProfile: NOTE_AGENT,
            responseUserProfiles: { [NOTE_AGENT.id]: NOTE_AGENT },
            isScreenSharing: false,
            isReconnecting: false,
            isTyping: false,
            availability: null,
            isUploadingFile: false,
            capabilities: {
              allowFileUploads: false,
              allowMultipleFileUploads: false,
              allowedFileUploadTypes: '',
            },
          });
        } finally {
          unsubscribe();
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      { serviceDeskFactory: desk.factory }
    );
  });

  it.each([
    ['names the next agent', NOTE_TRANSFER_AGENT],
    ['names no agent', undefined],
  ])(
    'the next agent joining ends the transfer when the desk %s',
    async (_, named) => {
      await withAgent(async (sdk, callback, seen) => {
        await callback().beginTransferToAnotherAgent(named);
        const before = seen.length;
        await callback().agentJoined(NOTE_TRANSFER_AGENT);
        expect(humanAgent(sdk)).toMatchObject({
          isTransferring: false,
          responseUserProfile: NOTE_TRANSFER_AGENT,
        });
        // The join that sets the agent is the one that clears the flag.
        expect(seen.slice(before).map((state) => state.isTransferring)).toEqual(
          seen.slice(before).map(() => false)
        );
      });
    }
  );

  it.each([
    [
      'serviceDesk.endConversation()',
      (sdk: ChatSDKHandle) => sdk.serviceDesk.endConversation(),
    ],
    [
      "the desk's end",
      (_: ChatSDKHandle, callback: () => ServiceDeskCallback) =>
        callback().agentEndedChat(),
    ],
    [
      'restartConversation()',
      (sdk: ChatSDKHandle) => sdk.messaging.restartConversation(),
    ],
  ])('ending the agent conversation ends the transfer: %s', async (_, end) => {
    await withAgent(async (sdk, callback) => {
      await callback().beginTransferToAnotherAgent();
      await end(sdk, callback);
      expect(humanAgent(sdk)).toMatchObject({
        isConnected: false,
        isTransferring: false,
      });
    });
  });

  it('a connect that fails during a transfer clears the flag', async () => {
    const desk = transferDesk();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await withSDK(
        async (sdk) => {
          try {
            await sdk.serviceDesk.startConversation();
            await desk.callback().beginTransferToAnotherAgent();
            expect(humanAgent(sdk)).toMatchObject({
              isConnecting: true,
              isConnected: false,
              isTransferring: true,
            });
            await desk
              .callback()
              .setErrorStatus({ type: ErrorType.CONNECTING });
            expect(humanAgent(sdk)).toMatchObject({
              isConnecting: false,
              isConnected: false,
              isTransferring: false,
            });
          } finally {
            await sdk.serviceDesk.endConversation();
          }
        },
        () => undefined,
        { serviceDeskFactory: desk.factory }
      );
    } finally {
      error.mockRestore();
    }
  });

  // The desk names an agent before anyone joins, so the state already reads
  // connected when the connection fails.
  it('a connect that fails after a named transfer leaves no agent connected', async () => {
    const desk = transferDesk();
    const saved: Connection[] = [];
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await withSDK(
        async (sdk) => {
          try {
            await sdk.serviceDesk.startConversation();
            await desk
              .callback()
              .beginTransferToAnotherAgent(NOTE_TRANSFER_AGENT);
            expect(humanAgent(sdk)).toMatchObject({
              isConnected: true,
              isTransferring: true,
              responseUserProfile: NOTE_TRANSFER_AGENT,
            });
            await desk
              .callback()
              .setErrorStatus({ type: ErrorType.CONNECTING });
            const ended = {
              isConnected: false,
              isTransferring: false,
              responseUserProfile: null as null,
            };
            expect(humanAgent(sdk)).toMatchObject({
              ...ended,
              isConnecting: false,
            });
            // A reload must not reconnect to an agent who never joined.
            expect(saved[saved.length - 1]).toMatchObject(ended);
          } finally {
            await sdk.serviceDesk.endConversation();
          }
        },
        () => undefined,
        {
          serviceDeskFactory: desk.factory,
          humanAgentState: {
            onStateChange: (state) => {
              saved.push(state);
            },
          },
        }
      );
    } finally {
      error.mockRestore();
    }
  });

  it('a connection lost after a named transfer, before anyone joins, ends the agent chat', async () => {
    const desk = transferDesk();
    const saved: Connection[] = [];
    const ends: BusEventHumanAgentEndChat[] = [];
    await withSDK(
      async (sdk) => {
        const ended: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_END_CHAT,
          handler: (event: BusEventHumanAgentEndChat) => {
            ends.push(event);
          },
        };
        sdk.on(ended);
        try {
          await sdk.serviceDesk.startConversation();
          await desk
            .callback()
            .beginTransferToAnotherAgent(NOTE_TRANSFER_AGENT);
          expect(humanAgent(sdk).isConnected).toBe(true);
          await desk.callback().setErrorStatus(LOST_CONNECTION);
          const cleared = {
            isConnected: false,
            isTransferring: false,
            responseUserProfile: null as null,
          };
          expect(humanAgent(sdk)).toMatchObject({
            ...cleared,
            isConnecting: false,
          });
          expect(sdk.state.get().isReadonly).toBe(false);
          // A reload must not reconnect to an agent who never joined.
          expect(saved[saved.length - 1]).toMatchObject(cleared);
          expect(ends).toEqual([
            {
              type: BusEventType.HUMAN_AGENT_END_CHAT,
              endedByHumanAgent: false,
              requestCancelled: false,
            },
          ]);
          // The user can ask for an agent again.
          await sdk.serviceDesk.startConversation();
          expect(humanAgent(sdk).isConnecting).toBe(true);
        } finally {
          sdk.off(ended);
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      {
        serviceDeskFactory: desk.factory,
        humanAgentState: {
          onStateChange: (state) => {
            saved.push(state);
          },
        },
      }
    );
  });

  it.each([
    ['with no transfer', async (): Promise<void> => undefined, NOTE_AGENT],
    [
      'during a transfer that names the next agent',
      (callback: ServiceDeskCallback) =>
        callback.beginTransferToAnotherAgent(NOTE_TRANSFER_AGENT),
      NOTE_TRANSFER_AGENT,
    ],
    [
      'after the named agent joins',
      async (callback: ServiceDeskCallback) => {
        await callback.beginTransferToAnotherAgent(NOTE_TRANSFER_AGENT);
        await callback.agentJoined(NOTE_TRANSFER_AGENT);
      },
      NOTE_TRANSFER_AGENT,
    ],
  ])(
    'a connection lost once an agent has joined can recover: %s',
    async (_, arrange, profile) => {
      await withAgent(async (sdk, callback) => {
        await arrange(callback());
        await callback().setErrorStatus(LOST_CONNECTION);
        expect(sdk.state.get().isReadonly).toBe(true);
        expect(humanAgent(sdk)).toMatchObject({
          isConnected: true,
          responseUserProfile: profile,
        });
        await callback().setErrorStatus({
          type: ErrorType.DISCONNECTED,
          isDisconnected: false,
        });
        expect(sdk.state.get().isReadonly).toBe(false);
        expect(humanAgent(sdk).isConnected).toBe(true);
      });
    }
  );

  it.each([
    ['names the next agent', NOTE_TRANSFER_AGENT],
    ['names no agent', undefined],
  ])(
    'a transfer that fails to connect ends the chat with the current agent when the desk %s',
    async (_, named) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await withAgent(async (sdk, callback) => {
          await callback().agentTyping(true);
          await callback().beginTransferToAnotherAgent(named);
          await callback().setErrorStatus({ type: ErrorType.CONNECTING });
          expect(humanAgent(sdk)).toMatchObject({
            isConnected: false,
            isConnecting: false,
            isTransferring: false,
            isTyping: false,
            responseUserProfile: null,
          });
          // The failed chat is over, so the user can ask for an agent again.
          await sdk.serviceDesk.startConversation();
          expect(humanAgent(sdk)).toMatchObject({
            isConnected: false,
            isConnecting: true,
          });
        });
      } finally {
        error.mockRestore();
      }
    }
  );

  it('a restored conversation keeps a transfer in progress', async () => {
    const connection = await savedTransfer();
    const restored = transferDesk();
    await withSDK(
      async (sdk) => {
        try {
          // Hydration, including the desk's reconnect, finishes before create resolves.
          expect(restored.reconnects()).toBe(1);
          expect(humanAgent(sdk).isConnected).toBe(true);
          expect(humanAgent(sdk).isTransferring).toBe(true);
          await restored.callback().agentJoined(NOTE_TRANSFER_AGENT);
          expect(humanAgent(sdk)).toMatchObject({
            isTransferring: false,
            responseUserProfile: NOTE_TRANSFER_AGENT,
          });
        } finally {
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      {
        serviceDeskFactory: restored.factory,
        humanAgentState: { initialState: connection },
      }
    );
  });

  it('a failed reconnect clears a restored transfer', async () => {
    const connection = await savedTransfer();
    const restored = transferDesk({ reconnect: async () => false });
    await withSDK(
      async (sdk) => {
        await vi.waitFor(() => expect(humanAgent(sdk).isConnected).toBe(false));
        expect(humanAgent(sdk).isTransferring).toBe(false);
      },
      () => undefined,
      {
        serviceDeskFactory: restored.factory,
        humanAgentState: { initialState: connection },
      }
    );
  });

  it('a restored transfer with no connection reads false', async () => {
    const restored = transferDesk();
    const sdk = await createChatSDK({
      namespace: 'sdk-agent-transfer-unconnected',
      serviceDeskFactory: restored.factory,
      humanAgentState: {
        initialState: {
          isConnected: false,
          isSuspended: false,
          isTransferring: true,
          responseUserProfiles: {},
        },
      },
      messaging: { skipWelcome: true },
    });
    try {
      expect(humanAgent(sdk)).toMatchObject({
        isConnected: false,
        isTransferring: false,
      });
    } finally {
      sdk.destroy();
    }
  });
});
