/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKConfig, ChatSDKHandle, ChatSDKHandlers } from '../index';
import {
  ErrorType,
  type EndChatInfo,
  type ServiceDesk,
  type ServiceDeskCallback,
} from '../../types/config/ServiceDeskConfig';
import {
  BusEventType,
  type BusEventHumanAgentEndChat,
  type BusEventHumanAgentPreEndChat,
  type BusEventHumanAgentPreReceive,
  type BusEventHumanAgentReceive,
  type BusEventHumanAgentPreStartChat,
} from '../../types/events/eventBusTypes';
import {
  HumanAgentMessageType,
  MessageResponseTypes,
  UserType,
  type MessageResponse,
  type SystemMessageItem,
} from '../../types/messaging/Messages';
import { MessageState } from '../../types/config/MessagingConfig';
import {
  bounded,
  controlTimeouts,
  deferred,
  gate,
  nextTurn,
} from './helpers/lifecycleControl';
import { texts, withSDK } from './helpers/publicContract';

/**
 * A desk that records its start and end calls. Its `endChat` settles as `endWork` does, and its `startChat` as
 * `startWork` does.
 */
function recordingDesk(
  endWork: () => Promise<void> = async () => undefined,
  startWork: () => Promise<void> = async () => undefined
) {
  let callback: ServiceDeskCallback;
  let starts = 0;
  const endCalls: EndChatInfo[] = [];
  const factory: NonNullable<ChatSDKConfig['serviceDeskFactory']> = async (
    parameters
  ) => {
    callback = parameters.callback;
    const desk: ServiceDesk = {
      getName: () => 'Gate contract desk',
      startChat: async () => {
        starts += 1;
        await startWork();
      },
      endChat: async (info) => {
        endCalls.push(info);
        await endWork();
      },
      sendMessageToAgent: async () => undefined,
    };
    return desk;
  };
  return {
    factory,
    endCalls,
    get starts() {
      return starts;
    },
    get callback() {
      return callback;
    },
    join: async (sdk: ChatSDKHandle) => {
      await sdk.serviceDesk.startConversation();
      await callback.agentJoined({
        id: 'gate-agent',
        nickname: 'Gate agent',
        user_type: UserType.HUMAN,
      });
    },
  };
}

/** Records every `human_agent:endChat` the chat fires. */
function recordEndChat(sdk: ChatSDKHandle) {
  const ends: BusEventHumanAgentEndChat[] = [];
  const handler: ChatSDKHandlers = {
    type: BusEventType.HUMAN_AGENT_END_CHAT,
    handler: (event: BusEventHumanAgentEndChat) => {
      ends.push(event);
    },
  };
  sdk.on(handler);
  return { ends, stop: () => sdk.off(handler) };
}

/** The response types of the last message in the conversation. */
function lastTypes(sdk: ChatSDKHandle) {
  const { messages } = sdk.state.get();
  const last = messages[messages.length - 1] as MessageResponse;
  return last?.output?.generic.map((item) => item.response_type);
}

function withDesk(
  desk: ReturnType<typeof recordingDesk>,
  run: (sdk: ChatSDKHandle) => Promise<void>
) {
  return withSDK(run, () => undefined, { serviceDeskFactory: desk.factory });
}

describe('SDK human_agent:pre:startChat gate', () => {
  it('stops a start canceled after an await: no desk call, endChat as a cancelled request, and the call resolves', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      const preStart: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
        handler: async (event: BusEventHumanAgentPreStartChat) => {
          await Promise.resolve();
          event.cancel = true;
        },
      };
      sdk.on(preStart);
      const recorded = recordEndChat(sdk);
      try {
        await expect(
          sdk.serviceDesk.startConversation()
        ).resolves.toBeUndefined();
        expect(desk.starts).toBe(0);
        expect(sdk.state.get().humanAgent.isConnecting).toBe(false);
        expect(recorded.ends).toEqual([
          {
            type: BusEventType.HUMAN_AGENT_END_CHAT,
            endedByHumanAgent: false,
            requestCancelled: true,
          },
        ]);
        // The canceled start left nothing running, so the next one starts.
        sdk.off(preStart);
        await sdk.serviceDesk.startConversation();
        expect(desk.starts).toBe(1);
      } finally {
        sdk.off(preStart);
        recorded.stop();
        await sdk.serviceDesk.endConversation();
      }
    });
  });

  it('rejects a start whose handler throws with the thrown value, shows the connecting error, and logs once', async () => {
    const desk = recordingDesk();
    const failure = new Error('Gate contract start failure');
    await withDesk(desk, async (sdk) => {
      const preStart: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
        handler: async () => {
          await Promise.resolve();
          throw failure;
        },
      };
      sdk.on(preStart);
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      logged.mockClear();
      try {
        await expect(sdk.serviceDesk.startConversation()).rejects.toBe(failure);
        expect(desk.starts).toBe(0);
        expect(sdk.state.get().humanAgent.isConnecting).toBe(false);
        expect(lastTypes(sdk)).toEqual([MessageResponseTypes.INLINE_ERROR]);
        expect(recorded.ends).toEqual([
          {
            type: BusEventType.HUMAN_AGENT_END_CHAT,
            endedByHumanAgent: false,
            requestCancelled: true,
          },
        ]);
        expect(
          logged.mock.calls.filter((call) => call.includes(failure))
        ).toHaveLength(1);
      } finally {
        logged.mockRestore();
        sdk.off(preStart);
        recorded.stop();
      }
    });
  });

  it('rejects a second start made while a failed start adds its connecting error', async () => {
    const desk = recordingDesk();
    const failure = new Error('Gate contract start failure');
    await withDesk(desk, async (sdk) => {
      let calls = 0;
      const preStart: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
        handler: () => {
          calls += 1;
          if (calls === 1) {
            throw failure;
          }
        },
      };
      sdk.on(preStart);
      let second: Promise<void> | undefined;
      const stopWatching = sdk.state.subscribe(() => {
        if (
          !second &&
          lastTypes(sdk)?.includes(MessageResponseTypes.INLINE_ERROR)
        ) {
          second = sdk.serviceDesk.startConversation();
          second.catch((): undefined => undefined);
        }
      });
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      try {
        await expect(sdk.serviceDesk.startConversation()).rejects.toBe(failure);
        expect(second).toBeDefined();
        await expect(second).rejects.toThrow(
          'already connecting, connected, or suspended'
        );
        expect(desk.starts).toBe(0);
        expect(sdk.state.get().humanAgent.isConnecting).toBe(false);
      } finally {
        stopWatching();
        logged.mockRestore();
        sdk.off(preStart);
        await Promise.allSettled([second]);
        await sdk.serviceDesk.endConversation();
      }
    });
  });

  it('still rejects a second start while a pre:startChat handler waits', async () => {
    const desk = recordingDesk();
    const entered = gate();
    const release = gate();
    await withDesk(desk, async (sdk) => {
      const preStart: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
        handler: async () => {
          entered.resolve();
          await release.promise;
        },
      };
      sdk.on(preStart);
      const first = sdk.serviceDesk.startConversation();
      try {
        await bounded(entered.promise, 'Held pre:startChat');
        await expect(sdk.serviceDesk.startConversation()).rejects.toThrow(
          'already connecting, connected, or suspended'
        );
        release.resolve();
        await bounded(first, 'First start');
        expect(desk.starts).toBe(1);
      } finally {
        release.resolve();
        await bounded(Promise.allSettled([first]), 'Start cleanup');
        sdk.off(preStart);
        await sdk.serviceDesk.endConversation();
      }
    });
  });

  /**
   * Starts a chat and ends it, as `end` does, while its `pre:startChat` handler waits. The handler then finishes as
   * `settle` does.
   */
  async function endHeldStart(
    sdk: ChatSDKHandle,
    settle: () => void,
    end = () => sdk.serviceDesk.endConversation()
  ) {
    const entered = gate();
    const release = gate();
    let calls = 0;
    const preStart: ChatSDKHandlers = {
      type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
      handler: async () => {
        calls += 1;
        if (calls === 1) {
          entered.resolve();
          await release.promise;
          settle();
        }
      },
    };
    sdk.on(preStart);
    const start = sdk.serviceDesk.startConversation();
    await bounded(entered.promise, 'Held pre:startChat');
    await bounded(end(), 'End');
    return {
      start,
      release: release.resolve,
      stop: async () => {
        release.resolve();
        await Promise.allSettled([start]);
        sdk.off(preStart);
        await sdk.serviceDesk.endConversation();
      },
    };
  }

  it.each([
    ['accepts', (): void => undefined],
    [
      'throws',
      () => {
        throw new Error('Gate contract late start failure');
      },
    ],
  ])(
    'stops a start the host ends while its handler waits, when the handler then %s: no desk start, one endChat, and the start resolves',
    async (_case, settle) => {
      const desk = recordingDesk();
      await withDesk(desk, async (sdk) => {
        const recorded = recordEndChat(sdk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        const held = await endHeldStart(sdk, settle);
        try {
          held.release();
          await expect(bounded(held.start, 'Start')).resolves.toBeUndefined();
          expect(desk.starts).toBe(0);
          expect(sdk.state.get().humanAgent.isConnecting).toBe(false);
          expect(recorded.ends).toEqual([
            {
              type: BusEventType.HUMAN_AGENT_END_CHAT,
              endedByHumanAgent: false,
              requestCancelled: true,
            },
          ]);
        } finally {
          await held.stop();
          logged.mockRestore();
          recorded.stop();
        }
      });
    }
  );

  it('keeps the next start going when an ended start stops after it', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      const recorded = recordEndChat(sdk);
      const held = await endHeldStart(sdk, () => undefined);
      try {
        const next = sdk.serviceDesk.startConversation();
        held.release();
        await bounded(Promise.all([held.start, next]), 'Both starts');
        expect(desk.starts).toBe(1);
        expect(sdk.state.get().humanAgent.isConnecting).toBe(true);
        expect(recorded.ends).toHaveLength(1);
      } finally {
        await held.stop();
        recorded.stop();
      }
    });
  });

  it.each(['restartConversation', 'clearConversation'] as const)(
    'stops a start when %s runs while its handler waits: one endChat, no desk start, and the next start works',
    async (reset) => {
      const desk = recordingDesk();
      await withDesk(desk, async (sdk) => {
        const recorded = recordEndChat(sdk);
        const held = await endHeldStart(
          sdk,
          () => undefined,
          () => sdk.messaging[reset]()
        );
        try {
          expect(recorded.ends).toEqual([
            {
              type: BusEventType.HUMAN_AGENT_END_CHAT,
              endedByHumanAgent: false,
              requestCancelled: true,
            },
          ]);
          held.release();
          await expect(bounded(held.start, 'Start')).resolves.toBeUndefined();
          expect(desk.starts).toBe(0);
          expect(sdk.state.get().humanAgent.isConnecting).toBe(false);

          await bounded(sdk.serviceDesk.startConversation(), 'Next start');
          expect(desk.starts).toBe(1);
          expect(recorded.ends).toHaveLength(1);
        } finally {
          await held.stop();
          recorded.stop();
        }
      });
    }
  );

  it('keeps a chat the desk is already connecting when clearConversation runs', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      const recorded = recordEndChat(sdk);
      try {
        await sdk.serviceDesk.startConversation();
        await bounded(sdk.messaging.clearConversation(), 'Clear');
        expect(sdk.state.get().humanAgent.isConnecting).toBe(true);
        expect(recorded.ends).toEqual([]);
        expect(desk.endCalls).toEqual([]);
      } finally {
        await sdk.serviceDesk.endConversation();
        recorded.stop();
      }
    });
  });
});

describe('SDK human_agent:pre:endChat gate for ends the user or host asks for', () => {
  it('keeps the chat when a handler cancels after an await: no desk end, no endChat, and the call resolves', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const preEnd: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
        handler: async (event: BusEventHumanAgentPreEndChat) => {
          await Promise.resolve();
          event.cancel = true;
        },
      };
      sdk.on(preEnd);
      const recorded = recordEndChat(sdk);
      try {
        await expect(
          sdk.serviceDesk.endConversation()
        ).resolves.toBeUndefined();
        expect(desk.endCalls).toEqual([]);
        expect(recorded.ends).toEqual([]);
        expect(sdk.state.get().humanAgent.isConnected).toBe(true);
      } finally {
        sdk.off(preEnd);
        recorded.stop();
        await sdk.serviceDesk.endConversation();
      }
    });
  });

  it('keeps the chat when a handler throws, rejects with the thrown value, and logs once', async () => {
    const desk = recordingDesk();
    const failure = new Error('Gate contract end failure');
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const preEnd: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
        handler: () => {
          throw failure;
        },
      };
      sdk.on(preEnd);
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      logged.mockClear();
      try {
        await expect(sdk.serviceDesk.endConversation()).rejects.toBe(failure);
        expect(desk.endCalls).toEqual([]);
        expect(recorded.ends).toEqual([]);
        expect(sdk.state.get().humanAgent.isConnected).toBe(true);
        expect(
          logged.mock.calls.filter((call) => call.includes(failure))
        ).toHaveLength(1);
      } finally {
        logged.mockRestore();
        sdk.off(preEnd);
        recorded.stop();
        await sdk.serviceDesk.endConversation();
      }
    });
  });
});

describe('SDK ends no pre:endChat handler can stop', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const stoppers: Array<
    [string, (event: BusEventHumanAgentPreEndChat) => void | Promise<void>]
  > = [
    [
      'cancels',
      (event) => {
        event.preEndChatPayload = 'kept';
        event.cancel = true;
      },
    ],
    [
      'throws',
      (event) => {
        event.preEndChatPayload = 'kept';
        throw new Error('Gate contract forced end failure');
      },
    ],
  ];

  it.each(stoppers)(
    'ends the chat when the agent ends it and a handler %s',
    async (_case, stop) => {
      const desk = recordingDesk();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const preEnd: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
          handler: stop,
        };
        sdk.on(preEnd);
        const recorded = recordEndChat(sdk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        try {
          await desk.callback.agentEndedChat();
          expect(desk.endCalls).toEqual([
            { endedByHumanAgent: true, preEndChatPayload: 'kept' },
          ]);
          expect(recorded.ends).toEqual([
            {
              type: BusEventType.HUMAN_AGENT_END_CHAT,
              endedByHumanAgent: true,
              requestCancelled: false,
            },
          ]);
          expect(sdk.state.get().humanAgent.isConnected).toBe(false);
        } finally {
          logged.mockRestore();
          sdk.off(preEnd);
          recorded.stop();
        }
      });
    }
  );

  it.each(stoppers)(
    'ends a live agent chat on a restart when a handler %s',
    async (_case, stop) => {
      const desk = recordingDesk();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const preEnd: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
          handler: stop,
        };
        sdk.on(preEnd);
        const recorded = recordEndChat(sdk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        try {
          await sdk.messaging.restartConversation();
          expect(desk.endCalls).toEqual([
            { endedByHumanAgent: false, preEndChatPayload: 'kept' },
          ]);
          expect(recorded.ends).toHaveLength(1);
          expect(sdk.state.get().humanAgent.isConnected).toBe(false);
        } finally {
          logged.mockRestore();
          sdk.off(preEnd);
          recorded.stop();
        }
      });
    }
  );

  it.each([
    ['the agent ends the chat', 'agent'],
    ['a restart ends the chat', 'restart'],
  ] as const)(
    'waits 5 seconds for a pre:endChat handler that never settles when %s, then ends without its payload',
    async (_case, how) => {
      const desk = recordingDesk();
      const never = gate();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const preEnd: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
          handler: async (event: BusEventHumanAgentPreEndChat) => {
            event.preEndChatPayload = 'too late';
            await never.promise;
          },
        };
        sdk.on(preEnd);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        let ending: Promise<void>;
        try {
          controlTimeouts();
          ending =
            how === 'agent'
              ? desk.callback.agentEndedChat()
              : sdk.messaging.restartConversation();
          await vi.advanceTimersByTimeAsync(4999);
          expect(desk.endCalls).toEqual([]);
          await vi.advanceTimersByTimeAsync(1);
          await ending;
          expect(desk.endCalls).toEqual([
            {
              endedByHumanAgent: how === 'agent',
              preEndChatPayload: undefined,
            },
          ]);
          expect(logged).toHaveBeenCalledWith(
            expect.stringContaining("didn't settle within 5 seconds")
          );
        } finally {
          vi.useRealTimers();
          never.resolve();
          await Promise.allSettled([ending]);
          logged.mockRestore();
          sdk.off(preEnd);
        }
      });
    }
  );
});

describe('SDK overlapping agent ends', () => {
  it('ends the chat once when a restart comes while the agent end waits on a pre:endChat handler', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const preEnd: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
        handler: () => never.promise,
      };
      sdk.on(preEnd);
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let agentEnd: Promise<void>;
      let restart: Promise<void>;
      try {
        controlTimeouts();
        agentEnd = desk.callback.agentEndedChat();
        restart = sdk.messaging.restartConversation();
        await vi.advanceTimersByTimeAsync(5000);
        await Promise.all([agentEnd, restart]);
        expect(desk.endCalls).toEqual([
          { endedByHumanAgent: true, preEndChatPayload: undefined },
        ]);
        expect(recorded.ends).toHaveLength(1);
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([agentEnd, restart]);
        logged.mockRestore();
        sdk.off(preEnd);
        recorded.stop();
      }
    });
  });

  it.each([
    ['the agent ends the chat', 'agent'],
    ['a restart ends the chat', 'restart'],
  ] as const)(
    'ends the chat within 5 seconds when %s while a user end waits on a pre:endChat handler, and the desk hears one end',
    async (_case, how) => {
      const desk = recordingDesk();
      const never = gate();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const preEnd: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
          handler: () => never.promise,
        };
        sdk.on(preEnd);
        const recorded = recordEndChat(sdk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        let userEnd: Promise<void>;
        let forced: Promise<void>;
        try {
          controlTimeouts();
          userEnd = sdk.serviceDesk.endConversation();
          forced =
            how === 'agent'
              ? desk.callback.agentEndedChat()
              : sdk.messaging.restartConversation();
          let forcedDone = false;
          forced.then(() => {
            forcedDone = true;
          });
          await vi.advanceTimersByTimeAsync(5000);
          expect(forcedDone).toBe(true);
          expect(desk.endCalls).toEqual([
            {
              endedByHumanAgent: how === 'agent',
              preEndChatPayload: undefined,
            },
          ]);
          expect(recorded.ends).toHaveLength(1);

          // The user end's handler settling later doesn't end the chat again.
          // (Its accept arrives after the cleanup's 5 seconds.)
          vi.useRealTimers();
          never.resolve();
          await bounded(userEnd, 'User end');
          expect(desk.endCalls).toHaveLength(1);
          expect(recorded.ends).toHaveLength(1);
        } finally {
          vi.useRealTimers();
          never.resolve();
          await Promise.allSettled([userEnd, forced]);
          logged.mockRestore();
          sdk.off(preEnd);
          recorded.stop();
        }
      });
    }
  );

  it.each([
    ['the agent ends the chat', 'agent'],
    ['a restart ends the chat', 'restart'],
  ] as const)(
    'fires no second pre:endChat when %s while a user end waits on a handler that then accepts',
    async (_case, how) => {
      const desk = recordingDesk();
      const entered = gate();
      const release = gate();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const seen: BusEventHumanAgentPreEndChat[] = [];
        const preEnd: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
          handler: async (event: BusEventHumanAgentPreEndChat) => {
            seen.push(event);
            entered.resolve();
            await release.promise;
            event.preEndChatPayload = 'user';
          },
        };
        sdk.on(preEnd);
        const recorded = recordEndChat(sdk);
        let userEnd: Promise<void>;
        let forced: Promise<void>;
        try {
          userEnd = sdk.serviceDesk.endConversation();
          await bounded(entered.promise, 'Held pre:endChat');
          forced =
            how === 'agent'
              ? desk.callback.agentEndedChat()
              : sdk.messaging.restartConversation();
          release.resolve();
          await bounded(Promise.all([userEnd, forced]), 'Both ends');
          expect(seen).toHaveLength(1);
          expect(desk.endCalls).toEqual([
            { endedByHumanAgent: false, preEndChatPayload: 'user' },
          ]);
          expect(recorded.ends).toHaveLength(1);
        } finally {
          release.resolve();
          await Promise.allSettled([userEnd, forced]);
          sdk.off(preEnd);
          recorded.stop();
        }
      });
    }
  );

  it.each([
    ['the agent ends the chat', 'agent'],
    ['a restart ends the chat', 'restart'],
  ] as const)(
    'fires pre:endChat for the forced end when %s while a user end waits on a handler that then cancels',
    async (_case, how) => {
      const desk = recordingDesk();
      const entered = gate();
      const release = gate();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const seen: BusEventHumanAgentPreEndChat[] = [];
        const preEnd: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
          handler: async (event: BusEventHumanAgentPreEndChat) => {
            seen.push(event);
            if (seen.length === 1) {
              entered.resolve();
              await release.promise;
              event.cancel = true;
            } else {
              event.preEndChatPayload = 'forced';
            }
          },
        };
        sdk.on(preEnd);
        const recorded = recordEndChat(sdk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        let userEnd: Promise<void>;
        let forced: Promise<void>;
        try {
          userEnd = sdk.serviceDesk.endConversation();
          await bounded(entered.promise, 'Held pre:endChat');
          forced =
            how === 'agent'
              ? desk.callback.agentEndedChat()
              : sdk.messaging.restartConversation();
          release.resolve();
          await bounded(Promise.all([userEnd, forced]), 'Both ends');
          expect(seen).toHaveLength(2);
          expect(desk.endCalls).toEqual([
            {
              endedByHumanAgent: how === 'agent',
              preEndChatPayload: 'forced',
            },
          ]);
          expect(recorded.ends).toHaveLength(1);
        } finally {
          release.resolve();
          await Promise.allSettled([userEnd, forced]);
          logged.mockRestore();
          sdk.off(preEnd);
          recorded.stop();
        }
      });
    }
  );

  it('ends the chat 5 seconds into a destroy while a user end waits on a handler that never settles', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const preEnd: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
        handler: () => never.promise,
      };
      sdk.on(preEnd);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let userEnd: Promise<void>;
      try {
        controlTimeouts();
        userEnd = sdk.serviceDesk.endConversation();
        sdk.destroy();
        await vi.advanceTimersByTimeAsync(4999);
        expect(desk.endCalls).toEqual([]);
        await vi.advanceTimersByTimeAsync(1);
        expect(desk.endCalls).toEqual([
          { endedByHumanAgent: false, preEndChatPayload: undefined },
        ]);
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([userEnd]);
        logged.mockRestore();
      }
    });
  });
});

/** Whether the message is the one that says the agent ended the chat. */
function isAgentEnded(message: MessageResponse) {
  return (
    message.output?.generic[0]?.agent_message_type ===
    HumanAgentMessageType.HUMAN_AGENT_ENDED_CHAT
  );
}

/** The message in the conversation that says the agent ended the chat. */
function shownAgentEnded(sdk: ChatSDKHandle) {
  return (sdk.state.get().messages as MessageResponse[]).find(isAgentEnded);
}

/** The title of a status message. */
function titleOf(message: MessageResponse | undefined) {
  return (message?.output.generic[0] as SystemMessageItem | undefined)?.title;
}

/**
 * Runs `handle` in `human_agent:pre:receive` for the message that says the agent ended the chat, and records the
 * `human_agent:receive` notices for it.
 */
function onAgentEnded(
  sdk: ChatSDKHandle,
  handle: (event: BusEventHumanAgentPreReceive) => void | Promise<void>
) {
  const received: MessageResponse[] = [];
  const preReceive: ChatSDKHandlers = {
    type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
    handler: (event: BusEventHumanAgentPreReceive): void | Promise<void> =>
      isAgentEnded(event.data) ? handle(event) : undefined,
  };
  const receive: ChatSDKHandlers = {
    type: BusEventType.HUMAN_AGENT_RECEIVE,
    handler: (event: BusEventHumanAgentReceive) => {
      if (isAgentEnded(event.data)) {
        received.push(event.data);
      }
    },
  };
  sdk.on([preReceive, receive]);
  return {
    received,
    stop: () => {
      sdk.off([preReceive, receive]);
    },
  };
}

/**
 * Holds the `human_agent:pre:receive` handlers for the message that says the agent ended the chat until `release`
 * settles. The handler saves the chat's title, then edits it, so a test can tell whether the edit shows.
 */
function holdAgentEndedMessage(sdk: ChatSDKHandle, release: Promise<void>) {
  let originalTitle: string | undefined;
  const held = onAgentEnded(sdk, async (event) => {
    const item = event.data.output.generic[0] as SystemMessageItem;
    originalTitle = item.title;
    item.title = 'too late';
    await release;
  });
  return { ...held, originalTitle: () => originalTitle };
}

describe('SDK forced ends share 5 seconds with the agent-ended message', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ends the chat 5 seconds into an agent end when a pre:receive handler for its message never settles, and shows the message without its edits', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const held = holdAgentEndedMessage(sdk, never.promise);
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let ending: Promise<void>;
      try {
        controlTimeouts();
        ending = desk.callback.agentEndedChat();
        let done = false;
        ending.then(() => {
          done = true;
        });
        await vi.advanceTimersByTimeAsync(4999);
        expect(recorded.ends).toEqual([]);
        await vi.advanceTimersByTimeAsync(1);
        expect(done).toBe(true);
        expect(recorded.ends).toEqual([
          {
            type: BusEventType.HUMAN_AGENT_END_CHAT,
            endedByHumanAgent: true,
            requestCancelled: false,
          },
        ]);
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);
        expect(held.originalTitle()).toMatch(/\S/);
        expect(titleOf(shownAgentEnded(sdk))).toBe(held.originalTitle());
        expect(logged).toHaveBeenCalledWith(
          expect.stringContaining(
            `"${BusEventType.HUMAN_AGENT_PRE_RECEIVE}" didn't settle within 5 seconds`
          )
        );
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([ending]);
        logged.mockRestore();
        held.stop();
        recorded.stop();
      }
    });
  });

  it('finishes a restart within 5 seconds when it comes while the agent-ended message waits on a pre:receive handler that never settles', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const held = holdAgentEndedMessage(sdk, never.promise);
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let agentEnd: Promise<void>;
      let restart: Promise<void>;
      try {
        controlTimeouts();
        agentEnd = desk.callback.agentEndedChat();
        await vi.advanceTimersByTimeAsync(1000);
        restart = sdk.messaging.restartConversation();
        let restarted = false;
        restart.then(() => {
          restarted = true;
        });
        await vi.advanceTimersByTimeAsync(3999);
        expect(restarted).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(restarted).toBe(true);
        expect(desk.endCalls).toEqual([
          expect.objectContaining({ endedByHumanAgent: true }),
        ]);
        expect(recorded.ends).toHaveLength(1);
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([agentEnd, restart]);
        logged.mockRestore();
        held.stop();
        recorded.stop();
      }
    });
  });

  it('gives the agent-ended message only the time pre:endChat handlers leave of the 5 seconds', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const preEnd: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
        handler: async (event: BusEventHumanAgentPreEndChat): Promise<void> => {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, 4000);
          });
          event.preEndChatPayload = 'in time';
        },
      };
      sdk.on(preEnd);
      const held = holdAgentEndedMessage(sdk, never.promise);
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let ending: Promise<void>;
      try {
        controlTimeouts();
        ending = desk.callback.agentEndedChat();
        await vi.advanceTimersByTimeAsync(4000);
        expect(desk.endCalls).toEqual([
          { endedByHumanAgent: true, preEndChatPayload: 'in time' },
        ]);
        await vi.advanceTimersByTimeAsync(999);
        expect(recorded.ends).toEqual([]);
        await vi.advanceTimersByTimeAsync(1);
        expect(recorded.ends).toHaveLength(1);
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([ending]);
        logged.mockRestore();
        sdk.off(preEnd);
        held.stop();
        recorded.stop();
      }
    });
  });
  it('shows an edit a pre:receive handler makes in time to the agent-ended message', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const edits = onAgentEnded(sdk, (event) => {
        (event.data.output.generic[0] as SystemMessageItem).title = 'edited';
      });
      try {
        await desk.callback.agentEndedChat();
        expect(titleOf(shownAgentEnded(sdk))).toBe('edited');
        expect(edits.received.map(titleOf)).toEqual(['edited']);
      } finally {
        edits.stop();
      }
    });
  });

  it('keeps the agent-ended message out when a pre:receive handler cancels it, fires no receive for it, and still ends the chat', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const recorded = recordEndChat(sdk);
      const cancels = onAgentEnded(sdk, async (event) => {
        await Promise.resolve();
        event.cancel = true;
      });
      try {
        await desk.callback.agentEndedChat();
        expect(shownAgentEnded(sdk)).toBeUndefined();
        expect(cancels.received).toEqual([]);
        expect(recorded.ends).toHaveLength(1);
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);
      } finally {
        cancels.stop();
        recorded.stop();
      }
    });
  });

  it('keeps the agent-ended message out when a pre:receive handler throws, logs it once, and still ends the chat', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const recorded = recordEndChat(sdk);
      const error = new Error('Gate contract receive failure');
      const throws = onAgentEnded(sdk, () => {
        throw error;
      });
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      try {
        await desk.callback.agentEndedChat();
        expect(shownAgentEnded(sdk)).toBeUndefined();
        expect(throws.received).toEqual([]);
        expect(logged).toHaveBeenCalledTimes(1);
        expect(logged).toHaveBeenCalledWith(expect.any(String), error);
        expect(recorded.ends).toHaveLength(1);
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);
      } finally {
        logged.mockRestore();
        throws.stop();
        recorded.stop();
      }
    });
  });

  it("takes the time the desk's endChat uses out of what the agent-ended message's handlers get", async () => {
    const desk = recordingDesk(
      () =>
        new Promise<void>((resolve) => {
          setTimeout(resolve, 3000);
        })
    );
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const held = holdAgentEndedMessage(sdk, never.promise);
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let ending: Promise<void>;
      try {
        controlTimeouts();
        ending = desk.callback.agentEndedChat();
        await vi.advanceTimersByTimeAsync(3000);
        expect(held.originalTitle()).toBeDefined();
        await vi.advanceTimersByTimeAsync(1999);
        expect(recorded.ends).toEqual([]);
        await vi.advanceTimersByTimeAsync(1);
        expect(recorded.ends).toHaveLength(1);
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([ending]);
        logged.mockRestore();
        held.stop();
        recorded.stop();
      }
    });
  });

  it('fires human_agent:receive with the same unedited message it shows when the message handlers time out', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const held = holdAgentEndedMessage(sdk, never.promise);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let ending: Promise<void>;
      try {
        controlTimeouts();
        ending = desk.callback.agentEndedChat();
        await vi.advanceTimersByTimeAsync(5000);
        const shown = shownAgentEnded(sdk);
        expect(held.received).toHaveLength(1);
        expect(held.received[0].id).toBe(shown?.id);
        expect(titleOf(held.received[0])).toBe(held.originalTitle());
        expect(titleOf(shown)).toBe(held.originalTitle());
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([ending]);
        logged.mockRestore();
        held.stop();
      }
    });
  });
});

/**
 * Holds the `human_agent:pre:receive` handlers for the message an end from `endConversation` shows until `release`
 * settles. The handler edits the title first, so a test can tell whether the edit is used.
 */
function holdUserEndMessage(sdk: ChatSDKHandle, release: Promise<void>) {
  const entered = gate();
  const received: MessageResponse[] = [];
  const isUserEnd = (message: MessageResponse) =>
    [
      HumanAgentMessageType.USER_ENDED_CHAT,
      HumanAgentMessageType.CHAT_WAS_ENDED,
    ].includes(message.output?.generic[0]?.agent_message_type);
  let originalTitle: string | undefined;
  const handlers: ChatSDKHandlers = [
    {
      type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      handler: async (event: BusEventHumanAgentPreReceive) => {
        if (isUserEnd(event.data)) {
          const item = event.data.output.generic[0] as SystemMessageItem;
          originalTitle = item.title;
          item.title = 'too late';
          entered.resolve();
          await release;
        }
      },
    },
    {
      type: BusEventType.HUMAN_AGENT_RECEIVE,
      handler: (event: BusEventHumanAgentReceive) => {
        if (isUserEnd(event.data)) {
          received.push(event.data);
        }
      },
    },
  ];
  sdk.on(handlers);
  return {
    entered: entered.promise,
    received,
    originalTitle: () => originalTitle,
    stop: () => {
      sdk.off(handlers);
    },
  };
}

describe('SDK user ends that another end waits for', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    [
      'a restart',
      (sdk: ChatSDKHandle) => {
        sdk.messaging.restartConversation();
      },
    ],
    [
      "the agent's end",
      (_sdk: ChatSDKHandle, desk: ReturnType<typeof recordingDesk>) => {
        desk.callback.agentEndedChat();
      },
    ],
    [
      'a destroy',
      (sdk: ChatSDKHandle) => {
        sdk.destroy();
      },
    ],
  ])(
    'gives the message of a user end 5 seconds from when %s starts to wait for it, and no limit before',
    async (_case, force) => {
      const desk = recordingDesk();
      const never = gate();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const held = holdUserEndMessage(sdk, never.promise);
        const recorded = recordEndChat(sdk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        let userEnd: Promise<void>;
        try {
          controlTimeouts();
          userEnd = sdk.serviceDesk.endConversation();
          await held.entered;
          // Nothing waits for this end yet, so its handler may take any time.
          await vi.advanceTimersByTimeAsync(60000);
          expect(recorded.ends).toEqual([]);

          force(sdk, desk);
          await vi.advanceTimersByTimeAsync(4999);
          expect(recorded.ends).toEqual([]);
          await vi.advanceTimersByTimeAsync(1);
          await bounded(userEnd, 'User end');
          expect(recorded.ends).toEqual([
            {
              type: BusEventType.HUMAN_AGENT_END_CHAT,
              endedByHumanAgent: false,
              requestCancelled: false,
            },
          ]);
          expect(desk.endCalls).toEqual([
            expect.objectContaining({ endedByHumanAgent: false }),
          ]);
          expect(held.originalTitle()).toMatch(/\S/);
          expect(held.received.map(titleOf)).toEqual([held.originalTitle()]);
        } finally {
          vi.useRealTimers();
          never.resolve();
          await Promise.allSettled([userEnd]);
          logged.mockRestore();
          held.stop();
          recorded.stop();
        }
      });
    }
  );

  it('finishes a restart 5 seconds after it starts to wait for a user end whose message handler never settles', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const held = holdUserEndMessage(sdk, never.promise);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let userEnd: Promise<void>;
      let restart: Promise<void>;
      try {
        controlTimeouts();
        userEnd = sdk.serviceDesk.endConversation();
        await held.entered;
        restart = sdk.messaging.restartConversation();
        let restarted = false;
        restart.then(() => {
          restarted = true;
        });
        await vi.advanceTimersByTimeAsync(4999);
        expect(restarted).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(restarted).toBe(true);
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);
        // The late handler changes nothing, and a new agent chat can start.
        vi.useRealTimers();
        never.resolve();
        await bounded(sdk.serviceDesk.startConversation(), 'Next start');
        expect(desk.starts).toBe(2);
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([userEnd, restart]);
        logged.mockRestore();
        held.stop();
        await sdk.serviceDesk.endConversation();
      }
    });
  });

  it('shares one 5 seconds between the pre:endChat and message handlers of a user end a restart waits for', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const preEnd: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
        handler: async (event: BusEventHumanAgentPreEndChat): Promise<void> => {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, 3000);
          });
          event.preEndChatPayload = 'user';
        },
      };
      sdk.on(preEnd);
      const held = holdUserEndMessage(sdk, never.promise);
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      let userEnd: Promise<void>;
      let restart: Promise<void>;
      try {
        controlTimeouts();
        userEnd = sdk.serviceDesk.endConversation();
        restart = sdk.messaging.restartConversation();
        let restarted = false;
        restart.then(() => {
          restarted = true;
        });
        await vi.advanceTimersByTimeAsync(3000);
        // The user's accepted end is the one the desk hears.
        expect(desk.endCalls).toEqual([
          { endedByHumanAgent: false, preEndChatPayload: 'user' },
        ]);
        await vi.advanceTimersByTimeAsync(1999);
        expect(restarted).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        expect(restarted).toBe(true);
        expect(desk.endCalls).toHaveLength(1);
        expect(recorded.ends).toHaveLength(1);
      } finally {
        vi.useRealTimers();
        never.resolve();
        await Promise.allSettled([userEnd, restart]);
        logged.mockRestore();
        sdk.off(preEnd);
        held.stop();
        recorded.stop();
      }
    });
  });
});

describe('SDK user ends that wait for another user end', () => {
  it('keeps a chat a human_agent:endChat handler starts, when a second end waited for the one that fired it', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      let next: Promise<void> | undefined;
      const restart: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_END_CHAT,
        handler: () => {
          next ??= desk.join(sdk);
        },
      };
      sdk.on(restart);
      try {
        const ends = [
          sdk.serviceDesk.endConversation(),
          sdk.serviceDesk.endConversation(),
        ];
        await bounded(Promise.all(ends), 'Both ends');
        expect(next).toBeDefined();
        await bounded(next, 'Next chat');
        expect(desk.endCalls).toHaveLength(1);
        expect(sdk.state.get().humanAgent.isConnected).toBe(true);
      } finally {
        sdk.off(restart);
        await sdk.serviceDesk.endConversation();
      }
    });
  });
});

describe('SDK user ends still waiting when the connection fails', () => {
  const agent = {
    id: 'gate-agent',
    nickname: 'Gate agent',
    user_type: UserType.HUMAN,
  };

  /** Joins an agent while the desk's `startChat` still runs, then asks to end the chat and holds that end's handler. */
  async function holdUserEnd(
    sdk: ChatSDKHandle,
    desk: ReturnType<typeof recordingDesk>
  ) {
    const entered = gate();
    const release = gate();
    const start = sdk.serviceDesk.startConversation();
    start.catch((): undefined => undefined);
    await vi.waitFor(() => expect(desk.starts).toBe(1));
    await desk.callback.agentJoined(agent);
    const preEnd: ChatSDKHandlers = {
      type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      handler: async () => {
        entered.resolve();
        await release.promise;
      },
    };
    sdk.on(preEnd);
    const userEnd = sdk.serviceDesk.endConversation();
    await bounded(entered.promise, 'Held pre:endChat');
    return {
      userEnd,
      release: release.resolve,
      stop: async () => {
        release.resolve();
        await Promise.allSettled([userEnd]);
        sdk.off(preEnd);
      },
    };
  }

  const failures: Array<
    [
      string,
      (
        desk: ReturnType<typeof recordingDesk>,
        failStart: (error: Error) => void
      ) => void | Promise<void>,
    ]
  > = [
    [
      'the desk reports a connecting error',
      (desk) => desk.callback.setErrorStatus({ type: ErrorType.CONNECTING }),
    ],
    [
      "the desk's startChat rejects",
      (_desk, failStart) => failStart(new Error('Gate contract desk failure')),
    ],
  ];

  it.each(failures)(
    'ends the chat once when %s, and the waiting end tells the desk nothing',
    async (_case, fail) => {
      const started = deferred<void>();
      const desk = recordingDesk(undefined, () => started.promise);
      await withDesk(desk, async (sdk) => {
        const recorded = recordEndChat(sdk);
        const held = await holdUserEnd(sdk, desk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        try {
          await fail(desk, started.reject);
          await vi.waitFor(() => expect(recorded.ends).toHaveLength(1));

          held.release();
          await bounded(held.userEnd, 'User end');
          expect(desk.endCalls).toEqual([]);
          expect(recorded.ends).toHaveLength(1);
        } finally {
          logged.mockRestore();
          started.resolve(undefined);
          await held.stop();
          recorded.stop();
        }
      });
    }
  );

  it.each(failures)(
    'keeps the next chat when %s and the waiting end settles after that chat starts',
    async (_case, fail) => {
      const started = deferred<void>();
      const desk = recordingDesk(undefined, () =>
        desk.starts === 1 ? started.promise : Promise.resolve()
      );
      await withDesk(desk, async (sdk) => {
        const recorded = recordEndChat(sdk);
        const held = await holdUserEnd(sdk, desk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        try {
          await fail(desk, started.reject);
          await vi.waitFor(() => expect(recorded.ends).toHaveLength(1));
          await sdk.serviceDesk.startConversation();
          await desk.callback.agentJoined(agent);

          held.release();
          await bounded(held.userEnd, 'User end');
          expect(desk.endCalls).toEqual([]);
          expect(sdk.state.get().humanAgent.isConnected).toBe(true);
        } finally {
          logged.mockRestore();
          started.resolve(undefined);
          await held.stop();
          await sdk.serviceDesk.endConversation();
          recorded.stop();
        }
      });
    }
  );

  it.each(failures)(
    'no longer reports a connected agent when %s after the agent joined',
    async (_case, fail) => {
      const started = deferred<void>();
      const desk = recordingDesk(undefined, () => started.promise);
      await withDesk(desk, async (sdk) => {
        const recorded = recordEndChat(sdk);
        const held = await holdUserEnd(sdk, desk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        try {
          expect(sdk.state.get().humanAgent.isConnected).toBe(true);
          await fail(desk, started.reject);
          await vi.waitFor(() => expect(recorded.ends).toHaveLength(1));
          // The end still waits, so only the failure can have cleared this.
          expect(sdk.state.get().humanAgent.isConnected).toBe(false);
        } finally {
          logged.mockRestore();
          started.resolve(undefined);
          await held.stop();
          recorded.stop();
        }
      });
    }
  );

  it('still ends the chat when the desk only loses its connection, which leaves the chat running', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      const recorded = recordEndChat(sdk);
      const held = await holdUserEnd(sdk, desk);
      try {
        await desk.callback.setErrorStatus({
          type: ErrorType.DISCONNECTED,
          isDisconnected: true,
        });
        expect(recorded.ends).toEqual([]);

        held.release();
        await bounded(held.userEnd, 'User end');
        expect(desk.endCalls).toHaveLength(1);
        expect(recorded.ends).toHaveLength(1);
      } finally {
        await held.stop();
        recorded.stop();
      }
    });
  });
});

describe('SDK starts the desk fails after they were ended', () => {
  const failure = new Error('Gate contract ended start failure');

  it.each<
    [
      string,
      (
        desk: ReturnType<typeof recordingDesk>,
        reject: (error: Error) => void
      ) => void | Promise<void>,
    ]
  >([
    ['rejects startChat', (_desk, reject) => reject(failure)],
    [
      'reports a connecting error and rejects startChat',
      async (desk, reject) => {
        const reported = desk.callback.setErrorStatus({
          type: ErrorType.CONNECTING,
        });
        reject(failure);
        await reported;
      },
    ],
  ])(
    'fires one endChat and shows no connecting error when the desk %s while it ends a connecting chat',
    async (_case, fail) => {
      const started = deferred<void>();
      const desk = recordingDesk(
        async () => {
          await fail(desk, started.reject);
          // Time for the chat to act on the failure before the desk's end settles.
          await new Promise((resolve) => setTimeout(resolve, 10));
        },
        () => started.promise
      );
      await withDesk(desk, async (sdk) => {
        const recorded = recordEndChat(sdk);
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        try {
          const before = sdk.state.get().messages.length;
          const start = sdk.serviceDesk.startConversation();
          start.catch((): undefined => undefined);
          await vi.waitFor(() => expect(desk.starts).toBe(1));
          await bounded(sdk.serviceDesk.endConversation(), 'End');
          await expect(bounded(start, 'Start')).rejects.toBe(failure);

          expect(recorded.ends).toEqual([
            {
              type: BusEventType.HUMAN_AGENT_END_CHAT,
              endedByHumanAgent: false,
              requestCancelled: true,
            },
          ]);
          expect(sdk.state.get().humanAgent.isConnecting).toBe(false);
          expect(sdk.state.get().messages).toHaveLength(before);
        } finally {
          logged.mockRestore();
          recorded.stop();
        }
      });
    }
  );

  it('keeps the next chat connecting when the desk rejects the startChat of an ended one', async () => {
    const first = deferred<void>();
    const desk = recordingDesk(undefined, () =>
      desk.starts === 1 ? first.promise : Promise.resolve()
    );
    await withDesk(desk, async (sdk) => {
      const recorded = recordEndChat(sdk);
      const logged = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined);
      try {
        const start = sdk.serviceDesk.startConversation();
        start.catch((): undefined => undefined);
        await vi.waitFor(() => expect(desk.starts).toBe(1));
        await bounded(sdk.serviceDesk.endConversation(), 'End');
        await bounded(sdk.serviceDesk.startConversation(), 'Next start');
        first.reject(failure);
        await expect(bounded(start, 'Start')).rejects.toBe(failure);

        expect(sdk.state.get().humanAgent.isConnecting).toBe(true);
        expect(recorded.ends).toHaveLength(1);
      } finally {
        logged.mockRestore();
        await sdk.serviceDesk.endConversation();
        recorded.stop();
      }
    });
  });
});

describe('SDK agent messages still waiting when their chat ends', () => {
  const LATE = 'Late agent message';

  /** Joins an agent and holds the `pre:receive` handler of every message that says {@link LATE}. */
  async function holdMessage(
    sdk: ChatSDKHandle,
    desk: ReturnType<typeof recordingDesk>
  ) {
    await desk.join(sdk);
    const entered = gate();
    const release = gate();
    const received: string[] = [];
    const preReceive: ChatSDKHandlers = {
      type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      handler: async (event: BusEventHumanAgentPreReceive) => {
        if (texts(event.data).includes(LATE)) {
          entered.resolve();
          await release.promise;
        }
      },
    };
    const receive: ChatSDKHandlers = {
      type: BusEventType.HUMAN_AGENT_RECEIVE,
      handler: (event: BusEventHumanAgentReceive): void => {
        received.push(...texts(event.data));
      },
    };
    sdk.on([preReceive, receive]);
    return {
      entered: bounded(entered.promise, 'Held pre:receive'),
      release: release.resolve,
      received,
      stop: () => {
        release.resolve();
        sdk.off([preReceive, receive]);
      },
    };
  }

  const shown = (sdk: ChatSDKHandle) =>
    JSON.stringify(sdk.state.get().messages).includes(LATE);

  type Desk = ReturnType<typeof recordingDesk>;
  const failConnection = (desk: Desk) =>
    desk.callback.setErrorStatus({ type: ErrorType.CONNECTING });

  /** The message that says {@link LATE}, and where it is in the conversation. */
  function lateMessage(sdk: ChatSDKHandle) {
    const messages = sdk.state.get().messages as MessageResponse[];
    const index = messages.findIndex((message) =>
      texts(message).includes(LATE)
    );
    return { index, message: messages[index] };
  }

  const indexOfNote = (sdk: ChatSDKHandle, type: HumanAgentMessageType) =>
    (sdk.state.get().messages as MessageResponse[]).findIndex(
      (message) => message.output.generic[0].agent_message_type === type
    );

  it.each<
    [
      string,
      HumanAgentMessageType,
      (sdk: ChatSDKHandle, desk: Desk) => Promise<void>,
    ]
  >([
    [
      'the host',
      HumanAgentMessageType.CHAT_WAS_ENDED,
      (sdk) => sdk.serviceDesk.endConversation(),
    ],
    [
      'the agent',
      HumanAgentMessageType.HUMAN_AGENT_ENDED_CHAT,
      (_sdk, desk) => desk.callback.agentEndedChat(),
    ],
  ])(
    "shows the agent's goodbye above the ended note when %s ends the chat while its pre:receive handler waits",
    async (_case, endedType, end) => {
      const desk = recordingDesk();
      await withDesk(desk, async (sdk) => {
        const held = await holdMessage(sdk, desk);
        try {
          const message = desk.callback.sendMessageToUser(LATE);
          await held.entered;
          // The ended note waits behind the held handler, so the end settles after the release.
          const ending = end(sdk, desk);
          await vi.waitFor(() => expect(desk.endCalls).toHaveLength(1));
          held.release();
          await bounded(Promise.all([message, ending]), 'Message and end');

          const late = lateMessage(sdk);
          expect(late.index).toBeGreaterThan(-1);
          expect(late.index).toBeLessThan(indexOfNote(sdk, endedType));
          expect(
            late.message.message_options.response_user_profile
          ).toMatchObject({ id: 'gate-agent' });
          expect(held.received).toContain(LATE);
          expect(sdk.state.get().humanAgent.isConnected).toBe(false);
        } finally {
          held.stop();
        }
      });
    }
  );

  it("shows the agent's goodbye when its handler settles after the agent's end ran out of time and finished", async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      const held = await holdMessage(sdk, desk);
      controlTimeouts();
      try {
        const message = desk.callback.sendMessageToUser(LATE);
        await held.entered;
        const ending = desk.callback.agentEndedChat();
        await vi.advanceTimersByTimeAsync(5000);
        await bounded(ending, 'End');
        const { humanAgent } = sdk.state.get();
        expect(humanAgent.isConnected).toBe(false);

        held.release();
        await bounded(message, 'Message');
        const late = lateMessage(sdk);
        expect(late.index).toBeGreaterThan(-1);
        expect(
          late.message.message_options.response_user_profile
        ).toMatchObject({ id: 'gate-agent' });
        expect(held.received).toContain(LATE);
        expect(sdk.state.get().humanAgent).toEqual(humanAgent);
      } finally {
        vi.useRealTimers();
        held.stop();
      }
    });
  });

  it.each<[string, (sdk: ChatSDKHandle, desk: Desk) => Promise<unknown>]>([
    ['the conversation restarts', (sdk) => sdk.messaging.restartConversation()],
    [
      'the chat ends and the conversation clears',
      async (sdk, desk) => {
        await failConnection(desk);
        await sdk.messaging.clearConversation();
      },
    ],
    [
      'the chat ends and another starts',
      async (sdk, desk) => {
        await failConnection(desk);
        await sdk.serviceDesk.startConversation();
      },
    ],
    [
      'the chat ends and another starts and ends',
      async (sdk, desk) => {
        await failConnection(desk);
        await sdk.serviceDesk.startConversation();
        await sdk.serviceDesk.endConversation();
      },
    ],
  ])(
    'keeps an agent message out when %s while its pre:receive handler waits',
    async (_case, act) => {
      const desk = recordingDesk();
      await withDesk(desk, async (sdk) => {
        const held = await holdMessage(sdk, desk);
        try {
          const message = desk.callback.sendMessageToUser(LATE);
          await held.entered;
          await bounded(act(sdk, desk), 'End');
          const { humanAgent } = sdk.state.get();
          held.release();
          await expect(bounded(message, 'Message')).resolves.toBeUndefined();
          expect(shown(sdk)).toBe(false);
          expect(held.received).not.toContain(LATE);
          expect(sdk.state.get().humanAgent).toEqual(humanAgent);
        } finally {
          held.stop();
          await sdk.serviceDesk.endConversation();
        }
      });
    }
  );

  /** A desk that sends {@link LATE} from its first `endChat`, without waiting for it. */
  function farewellDesk() {
    let message: Promise<void> | undefined;
    const desk = recordingDesk(async () => {
      message ??= desk.callback.sendMessageToUser(LATE);
    });
    return { desk, sent: () => bounded(message, 'Message') };
  }

  it('shows a message the desk sends from its endChat, when its handler settles after that end ran out of time and finished', async () => {
    const { desk, sent } = farewellDesk();
    await withDesk(desk, async (sdk) => {
      const held = await holdMessage(sdk, desk);
      controlTimeouts();
      try {
        const ending = desk.callback.agentEndedChat();
        await held.entered;
        await vi.advanceTimersByTimeAsync(5000);
        await bounded(ending, 'End');
        held.release();
        await sent();
        expect(shown(sdk)).toBe(true);
        expect(held.received).toContain(LATE);
      } finally {
        vi.useRealTimers();
        held.stop();
      }
    });
  });

  it.each([
    ['and no other chat starts', false],
    ['and another chat starts', true],
  ])(
    'keeps out a message the desk sends from its endChat during a restart, when its handler settles later %s',
    async (_case, startsNext) => {
      const { desk, sent } = farewellDesk();
      await withDesk(desk, async (sdk) => {
        const held = await holdMessage(sdk, desk);
        try {
          await bounded(sdk.messaging.restartConversation(), 'Restart');
          await held.entered;
          if (startsNext) {
            await bounded(sdk.serviceDesk.startConversation(), 'Next start');
          }
          held.release();
          await sent();
          expect(shown(sdk)).toBe(false);
          expect(held.received).not.toContain(LATE);
        } finally {
          held.stop();
          await sdk.serviceDesk.endConversation();
        }
      });
    }
  );
});

describe('SDK agent status notes still waiting when their chat ends', () => {
  const {
    HUMAN_AGENT_JOINED,
    RELOAD_WARNING,
    TRANSFER_TO_HUMAN_AGENT,
    HUMAN_AGENT_LEFT_CHAT,
    DISCONNECTED,
    SHARING_REQUESTED,
    CHAT_WAS_ENDED,
    HUMAN_AGENT_ENDED_CHAT,
  } = HumanAgentMessageType;
  const next = {
    id: 'next-agent',
    nickname: 'Next agent',
    user_type: UserType.HUMAN,
  };

  /** The agent message type of every item shown, in order. */
  const shownTypes = (sdk: ChatSDKHandle) =>
    sdk.state
      .get()
      .messages.flatMap((message) =>
        ((message as MessageResponse).output?.generic ?? []).map(
          (item) => item.agent_message_type
        )
      );

  /** Holds the `pre:receive` handler of the first note of this type. */
  function holdNote(sdk: ChatSDKHandle, type: HumanAgentMessageType) {
    const entered = gate();
    const release = gate();
    let held = false;
    const preReceive: ChatSDKHandlers = {
      type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
      handler: async (event: BusEventHumanAgentPreReceive) => {
        const [item] = event.data.output.generic;
        if (!held && item.agent_message_type === type) {
          held = true;
          entered.resolve();
          await release.promise;
        }
      },
    };
    sdk.on(preReceive);
    return {
      entered: bounded(entered.promise, 'Held note'),
      release: release.resolve,
      stop: () => {
        release.resolve();
        sdk.off(preReceive);
      },
    };
  }

  it.each<
    [
      string,
      HumanAgentMessageType,
      (desk: ReturnType<typeof recordingDesk>) => Promise<unknown>,
    ]
  >([
    [
      'transfers',
      TRANSFER_TO_HUMAN_AGENT,
      (desk) => desk.callback.beginTransferToAnotherAgent(),
    ],
    ['leaves', HUMAN_AGENT_LEFT_CHAT, (desk) => desk.callback.agentLeftChat()],
    [
      'loses the connection',
      DISCONNECTED,
      (desk) =>
        desk.callback.setErrorStatus({
          type: ErrorType.DISCONNECTED,
          isDisconnected: true,
        }),
    ],
    [
      'asks to share the screen',
      SHARING_REQUESTED,
      (desk) => desk.callback.screenShareRequest(),
    ],
  ])(
    'keeps the note and its state out of the next chat when the agent %s and the conversation restarts meanwhile',
    async (_case, type, act) => {
      const desk = recordingDesk();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const held = holdNote(sdk, type);
        try {
          const acted = act(desk);
          await held.entered;
          await bounded(sdk.messaging.restartConversation(), 'Restart');
          await bounded(sdk.serviceDesk.startConversation(), 'Next start');
          const joined = desk.callback.agentJoined(next);
          held.release();
          await bounded(Promise.all([acted, joined]), 'Both notes');

          expect(shownTypes(sdk)).toEqual([HUMAN_AGENT_JOINED]);
          expect(sdk.state.get().humanAgent).toMatchObject({
            isConnected: true,
            responseUserProfile: next,
          });
          // The input of the next chat still sends.
          await expect(sdk.messaging.send('hello')).resolves.toBeUndefined();
        } finally {
          held.stop();
          await sdk.serviceDesk.endConversation();
        }
      });
    }
  );

  it('keeps the joined note and its reload warning out when the conversation restarts meanwhile, and still warns in the next chat', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      const held = holdNote(sdk, HUMAN_AGENT_JOINED);
      try {
        const joined = desk.join(sdk);
        await held.entered;
        await bounded(sdk.messaging.restartConversation(), 'Restart');
        held.release();
        await bounded(joined, 'Joined');
        expect(shownTypes(sdk)).toEqual([]);
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);

        await bounded(desk.join(sdk), 'Next join');
        expect(shownTypes(sdk)).toEqual([HUMAN_AGENT_JOINED, RELOAD_WARNING]);
      } finally {
        held.stop();
        await sdk.serviceDesk.endConversation();
      }
    });
  });

  it.each<
    [
      string,
      HumanAgentMessageType,
      (
        sdk: ChatSDKHandle,
        desk: ReturnType<typeof recordingDesk>
      ) => Promise<void>,
    ]
  >([
    [
      'the agent',
      HUMAN_AGENT_ENDED_CHAT,
      (_sdk, desk) => desk.callback.agentEndedChat(),
    ],
    ['the host', CHAT_WAS_ENDED, (sdk) => sdk.serviceDesk.endConversation()],
  ])(
    'still shows the left and ended notes when %s ends the chat while the left note waits',
    async (_case, endedType, end) => {
      const desk = recordingDesk();
      await withDesk(desk, async (sdk) => {
        await desk.join(sdk);
        const held = holdNote(sdk, HUMAN_AGENT_LEFT_CHAT);
        try {
          const left = desk.callback.agentLeftChat();
          await held.entered;
          const ending = end(sdk, desk);
          await vi.waitFor(() => expect(desk.endCalls).toHaveLength(1));
          held.release();
          await bounded(Promise.all([left, ending]), 'Both notes');
          expect(shownTypes(sdk).slice(-2)).toEqual([
            HUMAN_AGENT_LEFT_CHAT,
            endedType,
          ]);
        } finally {
          held.stop();
        }
      });
    }
  );

  it('keeps the left note out of the new conversation when a restart ends the chat and no other starts', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const held = holdNote(sdk, HUMAN_AGENT_LEFT_CHAT);
      try {
        const left = desk.callback.agentLeftChat();
        await held.entered;
        await bounded(sdk.messaging.restartConversation(), 'Restart');
        held.release();
        await bounded(left, 'Left note');
        expect(shownTypes(sdk)).toEqual([]);
      } finally {
        held.stop();
      }
    });
  });

  it("shows the desk's last message and the left note when it ends the chat without waiting for them", async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const calls = [
        desk.callback.sendMessageToUser('Goodbye'),
        desk.callback.agentLeftChat(),
        desk.callback.agentEndedChat(),
      ];
      await bounded(Promise.all(calls), 'Last calls');
      expect(shownTypes(sdk).slice(-3)).toEqual([
        HumanAgentMessageType.FROM_HUMAN_AGENT,
        HUMAN_AGENT_LEFT_CHAT,
        HUMAN_AGENT_ENDED_CHAT,
      ]);
    });
  });

  it('shows no end notes in the new conversation when a restart comes while the ended note waits', async () => {
    const desk = recordingDesk();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const held = holdNote(sdk, CHAT_WAS_ENDED);
      controlTimeouts();
      try {
        const ending = sdk.serviceDesk.endConversation();
        await held.entered;
        const restart = sdk.messaging.restartConversation();
        await nextTurn();
        held.release();
        await bounded(Promise.all([ending, restart]), 'End and restart');
        // The "assistant returned" note comes after a delay.
        await vi.advanceTimersByTimeAsync(5000);
        expect(sdk.state.get().messages).toEqual([]);
      } finally {
        vi.useRealTimers();
        held.stop();
      }
    });
  });
});

describe('SDK human-agent notices', () => {
  it('ends the chat without waiting for a human_agent:endChat handler that never settles', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      await desk.join(sdk);
      const ended: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_END_CHAT,
        handler: () => never.promise,
      };
      sdk.on(ended);
      try {
        await bounded(sdk.serviceDesk.endConversation(), 'Agent end');
        expect(sdk.state.get().humanAgent.isConnected).toBe(false);
        // The next start isn't held behind the stuck handler either.
        await bounded(sdk.serviceDesk.startConversation(), 'Next start');
        expect(desk.starts).toBe(2);
      } finally {
        never.resolve();
        sdk.off(ended);
        await sdk.serviceDesk.endConversation();
      }
    });
  });

  it('adds a connect response without waiting for a human_agent:areAnyAgentsOnline handler that never settles', async () => {
    const desk = recordingDesk();
    const never = gate();
    await withDesk(desk, async (sdk) => {
      let fired = 0;
      const online: ChatSDKHandlers = {
        type: BusEventType.HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE,
        handler: () => {
          fired += 1;
          return never.promise;
        },
      };
      sdk.on(online);
      const connect = (id: string): MessageResponse => ({
        id,
        output: {
          generic: [
            { response_type: MessageResponseTypes.CONNECT_TO_HUMAN_AGENT },
          ],
        },
      });
      try {
        for (const id of ['gate-connect', 'gate-connect-2']) {
          await bounded(
            sdk.messaging.upsertMessage(id, MessageState.COMPLETE, () =>
              connect(id)
            ),
            id
          );
        }
        expect(fired).toBe(2);
      } finally {
        never.resolve();
        sdk.off(online);
      }
    });
  });
});
