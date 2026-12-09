/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { ChatSDKConfig, ChatSDKHandle, ChatSDKHandlers } from '../index';
import type {
  ServiceDesk,
  ServiceDeskCallback,
} from '../../types/config/ServiceDeskConfig';
import {
  BusEventType,
  type BusEventHumanAgentPreReceive,
  type BusEventHumanAgentReceive,
  type BusEventUserDefinedResponse,
} from '../../types/events/eventBusTypes';
import {
  HumanAgentMessageType,
  MessageResponseTypes,
  UserType,
  type MessageResponse,
  type TextItem,
  type UserDefinedItem,
} from '../../types/messaging/Messages';
import { storedResponse, texts, withSDK } from './helpers/publicContract';

function gate() {
  let resolve: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function bounded<T>(work: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} did not settle`)),
          5000
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** A desk whose callback the test drives, with an agent the test joins. */
function joinedDesk() {
  let callback: ServiceDeskCallback;
  const factory: NonNullable<ChatSDKConfig['serviceDeskFactory']> = async (
    parameters
  ) => {
    callback = parameters.callback;
    const desk: ServiceDesk = {
      getName: () => 'Public agent writeback desk',
      startChat: async () => undefined,
      endChat: async () => undefined,
      sendMessageToAgent: async () => undefined,
    };
    return desk;
  };
  return {
    factory,
    callback: () => callback,
    join: async (sdk: ChatSDKHandle) => {
      await sdk.serviceDesk.startConversation();
      await callback.agentJoined({
        id: 'writeback-agent',
        nickname: 'Writeback agent',
        user_type: UserType.HUMAN,
      });
    },
  };
}

describe('SDK agent receive policy', () => {
  it('can hide the joined note and cancel an awaited agent reply without disconnecting or blocking a later allowed reply', async () => {
    let callback: ServiceDeskCallback;
    const factory: NonNullable<ChatSDKConfig['serviceDeskFactory']> = async (
      parameters
    ) => {
      callback = parameters.callback;
      const desk: ServiceDesk = {
        getName: () => 'Public agent receive desk',
        startChat: async () => undefined,
        endChat: async () => undefined,
        sendMessageToAgent: async () => undefined,
      };
      return desk;
    };
    const entered = gate();
    const release = gate();
    const received: string[] = [];
    await withSDK(
      async (sdk) => {
        const policy: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
          handler: async (event: BusEventHumanAgentPreReceive) => {
            if (
              event.data.output.generic.some(
                (item) =>
                  item.agent_message_type ===
                  HumanAgentMessageType.HUMAN_AGENT_JOINED
              )
            ) {
              event.cancel = true;
            } else if (texts(event.data).includes('Cancel this agent reply')) {
              entered.resolve();
              await release.promise;
              event.cancel = true;
            }
          },
        };
        const delivery: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_RECEIVE,
          handler: (event: BusEventHumanAgentReceive): void => {
            received.push(...texts(event.data));
          },
        };
        sdk.on([policy, delivery]);
        let cancelled: Promise<void>;
        try {
          await sdk.serviceDesk.startConversation();
          await callback.agentJoined({
            id: 'visible-agent',
            nickname: 'Visible agent',
            user_type: UserType.HUMAN,
          });
          expect(sdk.state.get().humanAgent.isConnected).toBe(true);
          expect(
            sdk.state
              .get()
              .messages.flatMap((message) =>
                'output' in message ? message.output.generic : []
              )
              .some(
                (item) =>
                  item.agent_message_type ===
                  HumanAgentMessageType.HUMAN_AGENT_JOINED
              )
          ).toBe(false);
          cancelled = callback.sendMessageToUser('Cancel this agent reply');
          void cancelled.catch((): void => undefined);
          await bounded(entered.promise, 'Real agent pre-receive entry');
          release.resolve();
          await bounded(cancelled, 'Cancelled real agent reply');
          await callback.sendMessageToUser('Current agent reply');
          expect(received).toEqual(['Current agent reply']);
          expect(
            sdk.state
              .get()
              .messages.flatMap((message) =>
                'output' in message ? texts(message) : []
              )
          ).toContain('Current agent reply');
          expect(
            sdk.state
              .get()
              .messages.flatMap((message) =>
                'output' in message ? texts(message) : []
              )
          ).not.toContain('Cancel this agent reply');
          expect(sdk.state.get().humanAgent.isConnected).toBe(true);
        } finally {
          release.resolve();
          await bounded(
            Promise.allSettled([cancelled]),
            'Owned receive cleanup'
          );
          sdk.off([policy, delivery]);
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      { serviceDeskFactory: factory }
    );
  });

  it('stores the edits pre:receive handlers make to an agent message and its profile, under the ID the chat gave it, and none from receive', async () => {
    const desk = joinedDesk();
    const replacement = {
      id: 'writeback-agent',
      nickname: 'Renamed in pre:receive',
      user_type: UserType.HUMAN,
    };
    await withSDK(
      async (sdk) => {
        let preData: MessageResponse | undefined;
        let preID: string | undefined;
        let preType: HumanAgentMessageType | undefined;
        let received: BusEventHumanAgentReceive | undefined;
        let receiveEdit: unknown;
        const before: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
          handler: (event: BusEventHumanAgentPreReceive): void => {
            preData = event.data;
            preID = event.data.id;
            preType = event.data.output.generic[0].agent_message_type;
            (event.data.output.generic[0] as TextItem).text =
              'Edited before storing';
            event.responseUserProfile = replacement;
          },
        };
        const after: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_RECEIVE,
          handler: (event: BusEventHumanAgentReceive): void => {
            received = event;
            try {
              (event.data.output.generic[0] as TextItem).text =
                'Edited after storing';
            } catch (error) {
              receiveEdit = error;
            }
          },
        };
        try {
          await desk.join(sdk);
          expect(sdk.state.get().humanAgent.isConnected).toBe(true);
          sdk.on([before, after]);
          const message: MessageResponse = {
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Original agent text',
                },
              ],
            },
          };
          await bounded(
            desk.callback().sendMessageToUser(message),
            'Agent message'
          );
          expect(typeof preID).toBe('string');
          expect(preID).not.toBe('');
          expect(preType).toBe(HumanAgentMessageType.FROM_HUMAN_AGENT);
          // pre:receive edits the desk's own object, which takes the ID.
          expect(preData).toBe(message);
          expect(message.id).toBe(preID);
          expect(typeof message.history?.timestamp).toBe('number');
          // receive gets the chat's frozen copy, so its edit throws.
          expect(received.data).not.toBe(message);
          expect(Object.isFrozen(received.data)).toBe(true);
          expect(receiveEdit).toBeInstanceOf(TypeError);
          expect(received.data.id).toBe(preID);
          expect(texts(received.data)).toEqual(['Edited before storing']);
          expect(received.responseUserProfile).toEqual(replacement);
          const stored = storedResponse(sdk.state.get(), preID);
          expect(texts(stored)).toEqual(['Edited before storing']);
          expect(stored.message_options?.response_user_profile).toEqual(
            replacement
          );
          expect(sdk.state.get().humanAgent.isConnected).toBe(true);
        } finally {
          sdk.off([before, after]);
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      { serviceDeskFactory: desk.factory }
    );
  });

  it('rejects sendMessageToUser with a TypeError when a pre:receive handler changes the message id, and shows nothing', async () => {
    const desk = joinedDesk();
    await withSDK(
      async (sdk) => {
        let receives = 0;
        const handlers: ChatSDKHandlers = [
          {
            type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
            handler: (event: BusEventHumanAgentPreReceive): void => {
              event.data.id = 'renamed-in-pre-receive';
            },
          },
          {
            type: BusEventType.HUMAN_AGENT_RECEIVE,
            handler: (): void => {
              receives += 1;
            },
          },
        ];
        try {
          await desk.join(sdk);
          sdk.on(handlers);
          const count = sdk.state.get().messages.length;
          await expect(
            desk.callback().sendMessageToUser({
              id: 'agent-original-id',
              output: {
                generic: [
                  {
                    response_type: MessageResponseTypes.TEXT,
                    text: 'Kept out',
                  },
                ],
              },
            })
          ).rejects.toThrow(TypeError);
          expect(sdk.state.get().messages).toHaveLength(count);
          expect(receives).toBe(0);
        } finally {
          sdk.off(handlers);
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      { serviceDeskFactory: desk.factory }
    );
  });

  it('rejects sendMessageToUser with the value a pre:receive handler throws, shows nothing, and logs it once', async () => {
    const desk = joinedDesk();
    const failure = new Error('Agent pre:receive failure');
    await withSDK(
      async (sdk) => {
        const handler: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_PRE_RECEIVE,
          handler: async (): Promise<void> => {
            await Promise.resolve();
            throw failure;
          },
        };
        const logged = vi
          .spyOn(console, 'error')
          .mockImplementation(() => undefined);
        try {
          await desk.join(sdk);
          sdk.on(handler);
          const count = sdk.state.get().messages.length;
          logged.mockClear();
          await expect(
            desk.callback().sendMessageToUser('Failed agent reply')
          ).rejects.toBe(failure);
          expect(sdk.state.get().messages).toHaveLength(count);
          expect(
            logged.mock.calls.filter((call) => call.includes(failure))
          ).toHaveLength(1);
          expect(sdk.state.get().humanAgent.isConnected).toBe(true);
        } finally {
          logged.mockRestore();
          sdk.off(handler);
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      { serviceDeskFactory: desk.factory }
    );
  });

  it("doesn't hold the next agent message behind a receive handler that never settles", async () => {
    const desk = joinedDesk();
    const never = gate();
    await withSDK(
      async (sdk) => {
        const seen: string[] = [];
        const stuck: ChatSDKHandlers = {
          type: BusEventType.HUMAN_AGENT_RECEIVE,
          handler: (event: BusEventHumanAgentReceive) => {
            seen.push(...texts(event.data));
            return never.promise;
          },
        };
        try {
          await desk.join(sdk);
          sdk.on(stuck);
          await bounded(
            desk.callback().sendMessageToUser('First agent reply'),
            'First agent reply'
          );
          await bounded(
            desk.callback().sendMessageToUser('Second agent reply'),
            'Second agent reply'
          );
          expect(seen).toEqual(['First agent reply', 'Second agent reply']);
          expect(
            sdk.state
              .get()
              .messages.flatMap((message) =>
                'output' in message ? texts(message) : []
              )
          ).toEqual(
            expect.arrayContaining(['First agent reply', 'Second agent reply'])
          );
        } finally {
          never.resolve();
          sdk.off(stuck);
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      { serviceDeskFactory: desk.factory }
    );
  });

  it('stores an agent message as it arrived when a user-defined callback edits it, and still fires the callback for each item', async () => {
    const desk = joinedDesk();
    await withSDK(
      async (sdk) => {
        const seen: string[] = [];
        let held: ReturnType<typeof sdk.state.get> | undefined;
        const callback: ChatSDKHandlers = {
          type: BusEventType.USER_DEFINED_RESPONSE,
          handler: (event: BusEventUserDefinedResponse): void => {
            const value = String(
              (event.data.message as UserDefinedItem).user_defined?.value
            );
            seen.push(value);
            if (value === 'first') {
              try {
                (event.data.message as UserDefinedItem).user_defined.value =
                  'edited own item';
              } catch {
                // The event's item is frozen, so the edit throws.
              }
            }
            if (value === 'second') {
              // Taken, and not read, before a handler edits the earlier item.
              held = sdk.state.get();
              try {
                (
                  (event.data.fullMessage as MessageResponse).output
                    .generic[0] as UserDefinedItem
                ).user_defined.value = 'edited later';
              } catch {
                // The event's message is frozen, so the edit throws.
              }
            }
          },
        };
        try {
          await desk.join(sdk);
          sdk.on(callback);
          await bounded(
            desk.callback().sendMessageToUser({
              id: 'agent-user-defined',
              output: {
                generic: [
                  {
                    response_type: MessageResponseTypes.USER_DEFINED,
                    user_defined: { value: 'first' },
                  },
                  {
                    response_type: MessageResponseTypes.USER_DEFINED,
                    user_defined: { value: 'second' },
                  },
                ],
              },
            }),
            'Agent user-defined message'
          );
          expect(seen).toEqual(['first', 'second']);
          expect(held).toBeDefined();
          const kept = storedResponse(held, 'agent-user-defined');
          expect(Object.isFrozen(kept)).toBe(true);
          expect(kept.output.generic[0]).toMatchObject({
            user_defined: { value: 'first' },
          });
          expect(
            storedResponse(sdk.state.get(), 'agent-user-defined').output
              .generic[0]
          ).toMatchObject({ user_defined: { value: 'first' } });
        } finally {
          sdk.off(callback);
          await sdk.serviceDesk.endConversation();
        }
      },
      () => undefined,
      { serviceDeskFactory: desk.factory }
    );
  });
});
