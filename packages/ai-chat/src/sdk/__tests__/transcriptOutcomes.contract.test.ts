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
import {
  ErrorType,
  type ServiceDesk,
  type ServiceDeskCallback,
} from '../../types/config/ServiceDeskConfig';
import {
  BusEventType,
  type BusEventHumanAgentEndChat,
  type BusEventHumanAgentPreStartChat,
  type BusEventPreSend,
} from '../../types/events/eventBusTypes';
import { MessageErrorState } from '../../types/messaging/LocalMessageItem';
import type {
  MessageRequest,
  MessageResponse,
} from '../../types/messaging/Messages';
import {
  AGENT_NOTE_SCENARIOS,
  type AgentNoteScenario,
  NOTE_DESK_TEXT,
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

    it('sends the next message after a stop on a removed request', async () => {
      const sent: string[] = [];
      const entered = gate();
      const release = gate();
      await withSDK(
        async (sdk) => {
          const sending = watch(sdk.messaging.send('Remove, then stop'));
          try {
            await bounded(entered.promise, 'Transport entry');
            await sdk.messaging.removeMessages([
              sdk.state.get().messages[0].id,
            ]);
            await sdk.messaging.stop();
            await bounded(sending, 'Stopped send');
            await bounded(sdk.messaging.send('Next message'), 'Next send');
            expect(sent).toEqual(['Remove, then stop', 'Next message']);
          } finally {
            release.resolve();
          }
        },
        async (message) => {
          sent.push(message.input.text);
          if (sent.length === 1) {
            entered.resolve();
            await release.promise;
          }
        }
      );
    });

    it('marks a request stopped while a pre:send handler that renamed it waits', async () => {
      const sent: string[] = [];
      const entered = gate();
      const release = gate();
      await withSDK(
        async (sdk) => {
          const handler: ChatSDKHandlers = {
            type: BusEventType.PRE_SEND,
            handler: async (event: BusEventPreSend) => {
              event.data.id = 'renamed-in-pre-send';
              entered.resolve();
              await release.promise;
            },
          };
          sdk.on(handler);
          const sending = watch(sdk.messaging.send('Rename, then stop'));
          try {
            await bounded(entered.promise, 'Pre-send entry');
            await sdk.messaging.stop();
            await bounded(sending, 'Stopped send');
            const { messages } = sdk.state.get();
            expect(messages).toHaveLength(1);
            expect(messages[0].history).toMatchObject({ cancelled: true });
            release.resolve();
            sdk.off(handler);
            await bounded(sdk.messaging.send('Next message'), 'Next send');
            expect(sent).toEqual(['Next message']);
          } finally {
            release.resolve();
            sdk.off(handler);
          }
        },
        (message) => {
          sent.push(message.input.text);
        }
      );
    });

    it('marks a renamed request stopped after it was sent', async () => {
      const transport = heldTransport();
      await withSDK(async (sdk) => {
        const handler: ChatSDKHandlers = {
          type: BusEventType.PRE_SEND,
          handler: (event: BusEventPreSend): void => {
            event.data.id = 'renamed-and-sent';
          },
        };
        sdk.on(handler);
        const sending = watch(sdk.messaging.send('Rename, send, then stop'));
        try {
          await bounded(transport.entered[0].promise, 'Transport entry');
          expect(transport.requests[0].id).toBe('renamed-and-sent');
          await sdk.messaging.stop();
          await bounded(sending, 'Stopped send');
          const { messages } = sdk.state.get();
          expect(messages).toHaveLength(1);
          expect(messages[0].history).toMatchObject({ cancelled: true });
        } finally {
          transport.release.resolve();
          sdk.off(handler);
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
    type AgentRow = Pick<
      AgentNoteScenario,
      'desk' | 'agentJoinTimeoutSeconds' | 'drive'
    >;

    const row = (note: string): AgentRow =>
      AGENT_NOTE_SCENARIOS.find((scenario) => scenario.note === note);

    /** A desk whose start stays open until the chat ends it, which rejects it. */
    function deskThatRejectsWhenEnded() {
      const entered = gate();
      let rejectStart: (error: Error) => void;
      const desk: Partial<ServiceDesk> = {
        startChat: () =>
          new Promise<void>((_resolve, reject) => {
            rejectStart = reject;
            entered.resolve();
          }),
        endChat: async () => {
          rejectStart(new Error('The start was ended'));
          // Leaves the chat waiting on this end while the rejection lands.
          await new Promise<void>((resolve) => setImmediate(resolve));
        },
      };
      return { desk, entered };
    }

    /** Runs a row, recording what the host reads when `human_agent:endChat` fires. */
    async function runAgentRow(
      noteOrRow: string | AgentRow,
      check: (
        sdk: ChatSDKHandle,
        seen: { ends: ChatState[]; errors: ErrorData[] }
      ) => void,
      extraHandlers: Handler[] = []
    ) {
      const scenario =
        typeof noteOrRow === 'string' ? row(noteOrRow) : noteOrRow;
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

    it("reports a desk's own connecting text with the error", async () => {
      await runAgentRow(
        "Can't connect: the desk reports a connecting error with its own text",
        (sdk) => {
          expect(sdk.state.get().error).toMatchObject({
            otherData: {
              reason: 'connectFailed',
              errorInfo: { messageToUser: NOTE_DESK_TEXT },
            },
          });
        }
      );
    });

    it('reports a pre:startChat handler that throws as a failed connect', async () => {
      await runAgentRow(
        "Can't connect: a pre:startChat handler throws",
        (sdk, { ends, errors }) => {
          expect(ends.map(({ status }) => status)).toEqual(['error']);
          const { error } = sdk.state.get();
          expect(error).toMatchObject({
            errorType: OnErrorType.INTEGRATION_ERROR,
            otherData: { reason: 'connectFailed' },
          });
          expect(
            (error.otherData as { errorInfo: object }).errorInfo
          ).not.toHaveProperty('logInfo');
          expect(errors).toHaveLength(1);
        }
      );
    });

    it('keeps what a desk that disconnects while connecting reported', async () => {
      const cause = new Error('Socket closed');
      await runAgentRow(
        {
          drive: async (chat, callback) => {
            await chat.serviceDesk.startConversation();
            await callback().setErrorStatus({
              type: ErrorType.DISCONNECTED,
              isDisconnected: true,
              logInfo: cause,
            });
          },
        },
        (sdk) => {
          expect(sdk.state.get().error).toMatchObject({
            otherData: {
              reason: 'connectFailed',
              errorInfo: { logInfo: cause },
            },
          });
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

    it('leaves the error state alone when an end makes the pending start fail', async () => {
      const { desk, entered } = deskThatRejectsWhenEnded();
      await runAgentRow(
        {
          desk,
          drive: async (chat) => {
            const starting = chat.serviceDesk
              .startConversation()
              .catch((): void => undefined);
            await bounded(entered.promise, 'Desk start');
            await chat.serviceDesk.endConversation();
            await bounded(starting, 'Ended start');
          },
        },
        (sdk, { ends, errors }) => {
          expect(ends.length).toBeGreaterThan(0);
          expect(ends.every(({ status }) => status === 'ready')).toBe(true);
          expect(sdk.state.get().error).toBeNull();
          expect(errors).toEqual([]);
        }
      );
    });

    it('keeps the join timeout when ending the chat makes the pending start fail', async () => {
      const { desk, entered } = deskThatRejectsWhenEnded();
      await runAgentRow(
        {
          desk,
          agentJoinTimeoutSeconds: 1,
          drive: async (chat) => {
            const starting = chat.serviceDesk
              .startConversation()
              .catch((): void => undefined);
            await bounded(entered.promise, 'Desk start');
            // The timeout's end fails the start; let that failure finish before the check.
            await vi.advanceTimersByTimeAsync(1000);
            await bounded(starting, 'Ended start');
          },
        },
        (sdk, { errors }) => {
          expect(sdk.state.get().error).toMatchObject({
            otherData: { reason: 'joinTimeout' },
          });
          expect(errors).toHaveLength(1);
        }
      );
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
