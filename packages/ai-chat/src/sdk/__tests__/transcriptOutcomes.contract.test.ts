/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type {
  ChatSDKConfig,
  ChatSDKHandle,
  ChatSDKHandlers,
  ChatState,
  ErrorData,
} from '../index';
import { OnErrorType } from '../../types/config/ErrorConfig';
import { MessageState } from '../../types/config/MessagingConfig';
import type {
  ServiceDesk,
  ServiceDeskCallback,
} from '../../types/config/ServiceDeskConfig';
import {
  BusEventType,
  type BusEventHumanAgentEndChat,
  type BusEventHumanAgentPreStartChat,
} from '../../types/events/eventBusTypes';
import { MessageErrorState } from '../../types/messaging/LocalMessageItem';
import type {
  MessageRequest,
  MessageResponse,
} from '../../types/messaging/Messages';
import {
  AGENT_NOTE_SCENARIOS,
  expectHostResponsesOnly,
  textResponse,
  withSDK,
} from './helpers/publicContract';
import { bounded, gate } from './helpers/lifecycleControl';

type Handler = Exclude<ChatSDKHandlers, readonly unknown[]>;

type Send = NonNullable<
  NonNullable<ChatSDKConfig['messaging']>['customSendMessage']
>;

/** Keeps a promise's rejection from going unhandled before the test awaits it. */
function watch<T>(work: Promise<T>): Promise<T> {
  void work.catch((): void => undefined);
  return work;
}

/** A transport that holds each send until the test releases it. */
function heldTransport(
  onSend: (
    request: MessageRequest,
    instance: Parameters<Send>[2]
  ) => Promise<void> | void = () => undefined
) {
  const entered = [gate(), gate()];
  const release = gate();
  const requests: MessageRequest[] = [];
  const send: Send = async (request, _options, instance) => {
    const index = requests.length;
    requests.push(request);
    await onSend(request, instance);
    entered[index]?.resolve();
    await release.promise;
  };
  return { send, entered, release, requests };
}

function request(state: ChatState, id: string) {
  return state.messages.find((message) => message.id === id) as MessageRequest;
}

function replyTo(id: string, requestID: string): MessageResponse {
  return { ...textResponse(id, `Reply ${id}`), request_id: requestID };
}

/** Counts `stopStreaming` events while `run` runs. */
async function countingStops(
  sdk: ChatSDKHandle,
  run: () => Promise<void>
): Promise<number> {
  let stops = 0;
  const handler: ChatSDKHandlers = {
    type: BusEventType.STOP_STREAMING,
    handler: (): void => {
      stops += 1;
    },
  };
  sdk.on(handler);
  try {
    await run();
  } finally {
    sdk.off(handler);
  }
  return stops;
}

describe('SDK transcript outcomes', () => {
  describe('a cancelled request', () => {
    it('adds no response when a turn is cancelled before any reply', async () => {
      const transport = heldTransport();
      await withSDK(async (sdk) => {
        const sending = watch(sdk.messaging.send('Cancel before a reply'));
        try {
          await bounded(transport.entered[0].promise, 'Transport entry');
          await sdk.messaging.stop();
          await bounded(sending, 'Stopped send');
          expect(sdk.state.get().messages.map(({ id }) => id)).toEqual([
            transport.requests[0].id,
          ]);
          expectHostResponsesOnly(sdk, []);
        } finally {
          transport.release.resolve();
        }
      }, transport.send);
    });

    it('marks a request cancelled before any reply', async () => {
      const transport = heldTransport();
      await withSDK(async (sdk) => {
        const sending = watch(sdk.messaging.send('Mark the cancel'));
        try {
          await bounded(transport.entered[0].promise, 'Transport entry');
          const stops = await countingStops(sdk, async () => {
            await sdk.messaging.stop();
            await expect(
              bounded(sending, 'Stopped send')
            ).resolves.toBeUndefined();
          });
          expect(stops).toBe(1);
          expect(sdk.state.get().status).toBe('ready');
          expect(
            request(sdk.state.get(), transport.requests[0].id).history
          ).toMatchObject({ cancelled: true });
          expectHostResponsesOnly(sdk, []);
        } finally {
          transport.release.resolve();
        }
      }, transport.send);
    });

    it('adds no note when a stop follows a finished reply', async () => {
      const transport = heldTransport(async (sent, instance) => {
        const reply = replyTo('finished-reply', sent.id);
        await instance.messaging.upsertMessage(
          reply.id,
          MessageState.COMPLETE,
          () => reply
        );
      });
      await withSDK(async (sdk) => {
        const sending = watch(sdk.messaging.send('Finish, then stop'));
        try {
          await bounded(transport.entered[0].promise, 'Transport entry');
          await sdk.messaging.stop();
          await bounded(sending, 'Stopped send');
          expect(sdk.state.get().messages.map(({ id }) => id)).toEqual([
            transport.requests[0].id,
            'finished-reply',
          ]);
          expectHostResponsesOnly(sdk, ['finished-reply']);
        } finally {
          transport.release.resolve();
        }
      }, transport.send);
    });

    it('leaves a request unmarked when its reply had finished', async () => {
      const transport = heldTransport(async (sent, instance) => {
        const reply = replyTo('finished-reply', sent.id);
        await instance.messaging.upsertMessage(
          reply.id,
          MessageState.COMPLETE,
          () => reply
        );
      });
      await withSDK(async (sdk) => {
        const sending = watch(sdk.messaging.send('Finish, then stop'));
        try {
          await bounded(transport.entered[0].promise, 'Transport entry');
          await sdk.messaging.stop();
          await bounded(sending, 'Stopped send');
          expect(
            request(sdk.state.get(), transport.requests[0].id).history.cancelled
          ).toBeUndefined();
          expect(
            sdk.state.get().messages.some(({ id }) => id === 'finished-reply')
          ).toBe(true);
        } finally {
          transport.release.resolve();
        }
      }, transport.send);
    });

    it('leaves a request unmarked when its reply was streaming', async () => {
      const transport = heldTransport(async (sent, instance) => {
        const reply = replyTo('streaming-reply', sent.id);
        await instance.messaging.upsertMessage(
          reply.id,
          MessageState.STREAMING,
          () => reply
        );
      });
      await withSDK(async (sdk) => {
        const sending = watch(sdk.messaging.send('Stop while streaming'));
        try {
          await bounded(transport.entered[0].promise, 'Transport entry');
          await sdk.messaging.stop();
          await bounded(sending, 'Stopped send');
          expect(
            request(sdk.state.get(), transport.requests[0].id).history.cancelled
          ).toBeUndefined();
          expectHostResponsesOnly(sdk, ['streaming-reply']);
        } finally {
          transport.release.resolve();
        }
      }, transport.send);
    });

    it('leaves a cancelled silent request unmarked', async () => {
      const transport = heldTransport();
      await withSDK(async (sdk) => {
        const sending = watch(
          sdk.messaging.send('Silent cancel', { silent: true })
        );
        try {
          await bounded(transport.entered[0].promise, 'Transport entry');
          await sdk.messaging.stop();
          await bounded(sending, 'Stopped send');
          const { history } = request(
            sdk.state.get(),
            transport.requests[0].id
          );
          expect(history.silent).toBe(true);
          expect(history.cancelled).toBeUndefined();
          expectHostResponsesOnly(sdk, []);
        } finally {
          transport.release.resolve();
        }
      }, transport.send);
    });

    it('adds no notes while a restart cancels pending requests', async () => {
      const transport = heldTransport();
      await withSDK(async (sdk) => {
        const running = watch(sdk.messaging.send('Running request'));
        const queued = watch(sdk.messaging.send('Queued request'));
        const snapshots: ChatState[] = [];
        const unsubscribe = sdk.state.subscribe(() => {
          snapshots.push(sdk.state.get());
        });
        try {
          await bounded(transport.entered[0].promise, 'Transport entry');
          await sdk.messaging.restartConversation();
          await bounded(Promise.all([running, queued]), 'Cancelled sends');
          expect(snapshots.length).toBeGreaterThan(0);
          for (const snapshot of snapshots) {
            expectHostResponsesOnly({ state: { get: () => snapshot } }, []);
          }
          expect(sdk.state.get().messages).toEqual([]);
        } finally {
          unsubscribe();
          transport.release.resolve();
        }
      }, transport.send);
    });
  });

  describe('a failed silent send', () => {
    it('adds no response when a silent send fails', async () => {
      await withSDK(
        async (sdk) => {
          await expect(
            sdk.messaging.send('Silent failure', { silent: true })
          ).rejects.toThrow();
          expect(sdk.state.get().messages).toHaveLength(1);
          expectHostResponsesOnly(sdk, []);
        },
        () => Promise.reject(new Error('Silent transport failure'))
      );
    });

    it("adds no response when a silent send's handler throws", async () => {
      const failure = new Error('Silent pre:send failure');
      await withSDK(async (sdk) => {
        const handler: ChatSDKHandlers = {
          type: BusEventType.PRE_SEND,
          handler: () => {
            throw failure;
          },
        };
        sdk.on(handler);
        try {
          await expect(
            sdk.messaging.send('Silent handler failure', { silent: true })
          ).rejects.toBe(failure);
          expect(sdk.state.get().messages).toHaveLength(1);
          expectHostResponsesOnly(sdk, []);
        } finally {
          sdk.off(handler);
        }
      });
    });

    it('reports a failed silent send as data', async () => {
      const errors: ErrorData[] = [];
      const requests: MessageRequest[] = [];
      await withSDK(
        async (sdk) => {
          await expect(
            sdk.messaging.send('Silent failure', { silent: true })
          ).rejects.toThrow();
          expect(errors).toMatchObject([
            { errorType: OnErrorType.MESSAGE_COMMUNICATION },
          ]);
          expect(
            request(sdk.state.get(), requests[0].id).history.error_state
          ).toBe(MessageErrorState.FAILED);
          expect(sdk.state.get().status).toBe('error');
          expect(sdk.state.get().error).toMatchObject({
            errorType: OnErrorType.MESSAGE_COMMUNICATION,
            messageID: requests[0].id,
          });
        },
        (sent) => {
          requests.push(sent);
          return Promise.reject(new Error('Silent transport failure'));
        },
        { onError: (error) => errors.push(error) }
      );
    });
  });

  describe('outcomes that are already data', () => {
    // A failTurn on a streaming reply is pinned in turnFailure.contract.test.ts.

    it('reports a failed send on its request, in state, and to onError', async () => {
      const errors: ErrorData[] = [];
      const requests: MessageRequest[] = [];
      await withSDK(
        async (sdk) => {
          await expect(sdk.messaging.send('Failing send')).rejects.toThrow();
          const id = requests[0].id;
          expect(request(sdk.state.get(), id).history.error_state).toBe(
            MessageErrorState.FAILED
          );
          expect(sdk.state.get().status).toBe('error');
          expect(sdk.state.get().error).toMatchObject({
            errorType: OnErrorType.MESSAGE_COMMUNICATION,
            messageID: id,
          });
          expect(errors).toMatchObject([
            { errorType: OnErrorType.MESSAGE_COMMUNICATION },
          ]);
          expectHostResponsesOnly(sdk, []);
        },
        (sent) => {
          requests.push(sent);
          return Promise.reject(new Error('Transport failure'));
        },
        { onError: (error) => errors.push(error) }
      );
    });

    it('keeps stream_stopped as the host sent it', async () => {
      await withSDK(async (sdk) => {
        const reply = textResponse('stopped-reply', 'Partial');
        reply.output.generic[0].streaming_metadata = {
          id: 'stopped-item',
          stream_stopped: true,
        };
        await sdk.messaging.upsertMessage(
          reply.id,
          MessageState.COMPLETE,
          () => reply
        );
        const stored = sdk.state
          .get()
          .messages.find(({ id }) => id === reply.id) as MessageResponse;
        expect(stored.output.generic[0].streaming_metadata).toMatchObject({
          stream_stopped: true,
        });
        expectHostResponsesOnly(sdk, [reply.id]);
      });
    });

    it("reads an ERROR upsert's items as status error", async () => {
      await withSDK(async (sdk) => {
        await sdk.messaging.upsertMessage(
          'error-reply',
          MessageState.ERROR,
          () => textResponse('error-reply', 'Broken')
        );
        const items = sdk.state
          .get()
          .messageItems.filter(({ messageID }) => messageID === 'error-reply');
        expect(items.length).toBeGreaterThan(0);
        expect(items.every(({ status }) => status === 'error')).toBe(true);
        expectHostResponsesOnly(sdk, ['error-reply']);
      });
    });
  });

  describe('a human agent conversation that does not start', () => {
    const row = (note: string) =>
      AGENT_NOTE_SCENARIOS.find((scenario) => scenario.note === note);

    /** Runs a row, recording what the host reads when `human_agent:endChat` fires. */
    async function runAgentRow(
      note: string,
      check: (
        sdk: ChatSDKHandle,
        seen: { ends: ChatState[]; errors: ErrorData[] }
      ) => void,
      extraHandlers: Handler[] = []
    ) {
      const scenario = row(note);
      let callback: ServiceDeskCallback;
      const desk: Partial<ServiceDesk> = scenario?.desk ?? {};
      const errors: ErrorData[] = [];
      const ends: ChatState[] = [];
      const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await withSDK(
          async (sdk) => {
            const handlers: Handler[] = [
              {
                type: BusEventType.HUMAN_AGENT_END_CHAT,
                handler: (_event: BusEventHumanAgentEndChat): void => {
                  ends.push(sdk.state.get());
                },
              },
              ...extraHandlers,
            ];
            sdk.on(handlers);
            try {
              if (scenario.agentJoinTimeoutSeconds) {
                vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
                await scenario.drive(sdk, () => callback);
                await vi.advanceTimersByTimeAsync(
                  scenario.agentJoinTimeoutSeconds * 1000
                );
                vi.useRealTimers();
              } else {
                await scenario.drive(sdk, () => callback);
              }
              // The agent's inline errors are the status notes' to remove, so this checks only the report.
              check(sdk, { ends, errors });
            } finally {
              vi.useRealTimers();
              sdk.off(handlers);
              await sdk.serviceDesk.endConversation();
            }
          },
          () => undefined,
          {
            onError: (error) => errors.push(error),
            serviceDeskFactory: async (parameters) => {
              callback = parameters.callback;
              return {
                getName: () => 'SDK transcript outcome desk',
                startChat: async (): Promise<void> => undefined,
                endChat: async (): Promise<void> => undefined,
                sendMessageToAgent: async (): Promise<void> => undefined,
                ...desk,
              };
            },
            ...(scenario.agentJoinTimeoutSeconds && {
              serviceDesk: {
                agentJoinTimeoutSeconds: scenario.agentJoinTimeoutSeconds,
              },
            }),
          }
        );
      } finally {
        logged.mockRestore();
      }
    }

    it('reports a failed agent connect as an error', async () => {
      await runAgentRow(
        "Can't connect: the desk reports a connecting error",
        (sdk, { ends, errors }) => {
          expect(ends).toHaveLength(1);
          expect(ends[0].status).toBe('error');
          expect(ends[0].error).toMatchObject({
            errorType: OnErrorType.INTEGRATION_ERROR,
            otherData: { reason: 'connectFailed' },
          });
          expect(sdk.state.get().error).toMatchObject({
            errorType: OnErrorType.INTEGRATION_ERROR,
            otherData: { reason: 'connectFailed' },
          });
          expect(errors).toEqual([{ ...sdk.state.get().error }]);
        }
      );
    });

    it('reports a desk that throws on start as a failed connect', async () => {
      await runAgentRow(
        "Can't connect: the desk's startChat throws",
        (sdk, { ends, errors }) => {
          expect(ends.map(({ status }) => status)).toEqual(['error']);
          const { error } = sdk.state.get();
          expect(error).toMatchObject({
            errorType: OnErrorType.INTEGRATION_ERROR,
            otherData: { reason: 'connectFailed' },
          });
          const { errorInfo } = error.otherData as {
            errorInfo: { logInfo: unknown };
          };
          expect(errorInfo.logInfo).toEqual(
            new Error('Note desk startChat failure')
          );
          expect(errors).toHaveLength(1);
        }
      );
    });

    it('reports a join timeout as an error', async () => {
      await runAgentRow('No agent joined', (sdk, { ends, errors }) => {
        expect(ends.map(({ status }) => status)).toEqual(['error']);
        expect(sdk.state.get().error).toMatchObject({
          errorType: OnErrorType.INTEGRATION_ERROR,
          otherData: { reason: 'joinTimeout' },
        });
        expect(errors).toHaveLength(1);
      });
    });

    it('leaves the error state alone when a start is canceled', async () => {
      const cancel: Handler = {
        type: BusEventType.HUMAN_AGENT_PRE_START_CHAT,
        handler: (event: BusEventHumanAgentPreStartChat): void => {
          event.cancel = true;
        },
      };
      const ended: BusEventHumanAgentEndChat[] = [];
      await runAgentRow(
        "Can't connect: the desk reports a connecting error",
        (sdk, { ends, errors }) => {
          expect(ends.map(({ status }) => status)).toEqual(['ready']);
          expect(ended).toMatchObject([{ requestCancelled: true }]);
          expect(sdk.state.get().error).toBeNull();
          expect(errors).toEqual([]);
        },
        [
          cancel,
          {
            type: BusEventType.HUMAN_AGENT_END_CHAT,
            handler: (event: BusEventHumanAgentEndChat): void => {
              ended.push(event);
            },
          },
        ]
      );
    });
  });
});
