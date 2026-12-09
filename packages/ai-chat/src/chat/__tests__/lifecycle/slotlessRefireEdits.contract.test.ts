/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import {
  BusEventType,
  BusEventUserDefinedResponse,
  ChatInstance,
  MessageResponse,
  MessageState,
} from '../../../aiChatEntry.js';
import {
  contractElement,
  contractSetup,
  deferred,
  pause,
  responseOf,
  userDefinedItem,
} from '../helpers/contract/index.js';

// @covers config.lifecycle.reuseInstance config.lifecycle.releaseGraceMs
// @covers event.userDefinedResponse instance.messaging.upsertMessage state.messages
// @covers instance.messaging.addMessage
describe('user-defined responses received between reusable mounts', () => {
  contractSetup();

  it('keeps edits from both handlers when naming a message with two responses', async () => {
    const namespace = 'contract-slotless-refire-edits';
    const messageID = 'between-mounts';
    const properties = {
      namespace,
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      lifecycle: { reuseInstance: true, releaseGraceMs: 2000 },
    };
    const first = await contractElement('cds-aichat-container', {
      properties,
    });
    const releaseFirst = deferred();
    const firstStarted = deferred();
    const handled: string[] = [];
    const handlerErrors: string[] = [];
    const contextsBeforeSecond: unknown[] = [];
    const storedContextsBeforeSecond: unknown[] = [];
    const slots: string[] = [];
    let second: Awaited<ReturnType<typeof contractElement>>;
    try {
      await act(async () => first.remove());
      await pause();
      const response: MessageResponse = {
        ...responseOf(messageID, [
          userDefinedItem('first-item', { name: 'first' }),
          userDefinedItem('second-item', { name: 'second' }),
        ]),
        context: {},
      };
      await act(() =>
        first.instance.messaging.upsertMessage(
          messageID,
          MessageState.COMPLETE,
          () => response
        )
      );
      expect(
        first.instance.getState().messages.find(({ id }) => id === messageID)
          ?.context
      ).toEqual({});

      const handler = async (
        event: BusEventUserDefinedResponse,
        instance: ChatInstance
      ) => {
        if (event.data.fullMessage.id !== messageID) {
          return;
        }
        const name = String(event.data.message.user_defined?.name);
        slots.push(event.data.slot);
        if (name === 'first') {
          firstStarted.resolve();
          await releaseFirst.promise;
        } else {
          contextsBeforeSecond.push(event.data.fullMessage.context);
          storedContextsBeforeSecond.push(
            instance.getState().messages.find(({ id }) => id === messageID)
              ?.context
          );
        }
        try {
          event.data.fullMessage.context = {
            ...(event.data.fullMessage.context as Record<string, unknown>),
            [name]: true,
          };
        } catch (error) {
          handlerErrors.push(String(error));
          throw error;
        }
        handled.push(name);
      };
      const mounting = contractElement('cds-aichat-container', {
        properties: {
          ...properties,
          onBeforeRender: (instance: ChatInstance) => {
            instance.on({ type: BusEventType.USER_DEFINED_RESPONSE, handler });
          },
        },
      });
      await firstStarted.promise;
      expect(handled).toEqual([]);
      await act(async () => releaseFirst.resolve());
      second = await mounting;
      expect(handlerErrors).toEqual([]);
      await waitFor(() => expect(handled).toEqual(['first', 'second']));
      await pause();

      expect(slots).toHaveLength(2);
      expect(
        slots.every((slot) => typeof slot === 'string' && slot.length > 0)
      ).toBe(true);
      expect(storedContextsBeforeSecond).toEqual([{ first: true }]);
      expect({
        deliveredToSecond: contextsBeforeSecond,
        finalContext: second.instance
          .getState()
          .messages.find(({ id }) => id === messageID)?.context,
      }).toEqual({
        deliveredToSecond: [{ first: true }],
        finalContext: { first: true, second: true },
      });
    } finally {
      releaseFirst.resolve();
      first.remove();
      second?.remove();
    }
  });

  it('delivers committed response edits to the reasoning refire', async () => {
    const messageID = 'between-mounts-reasoning';
    const properties = {
      namespace: 'contract-slotless-refire-reasoning',
      openChatByDefault: false,
      messaging: { skipWelcome: true },
      lifecycle: { reuseInstance: true, releaseGraceMs: 2000 },
    };
    const first = await contractElement('cds-aichat-container', { properties });
    const handled: string[] = [];
    const reasoningContexts: unknown[] = [];
    const storedBeforeReasoning: unknown[] = [];
    const slots: string[] = [];
    let second: Awaited<ReturnType<typeof contractElement>>;
    try {
      await act(async () => first.remove());
      await pause();
      const response: MessageResponse = {
        ...responseOf(messageID, [
          userDefinedItem('first-item', { name: 'first' }),
          userDefinedItem('second-item', { name: 'second' }),
        ]),
        context: {},
        message_options: {
          reasoning: {
            content: [userDefinedItem('reasoning-item', { name: 'reasoning' })],
          },
        },
      };
      await act(() =>
        first.instance.messaging.upsertMessage(
          messageID,
          MessageState.COMPLETE,
          () => response
        )
      );
      second = await contractElement('cds-aichat-container', {
        properties: {
          ...properties,
          onBeforeRender: (instance: ChatInstance) => {
            instance.on({
              type: BusEventType.USER_DEFINED_RESPONSE,
              handler: async (event: BusEventUserDefinedResponse) => {
                if (event.data.fullMessage.id !== messageID) {
                  return;
                }
                const name = String(event.data.message.user_defined?.name);
                slots.push(event.data.slot);
                if (name === 'reasoning') {
                  reasoningContexts.push(event.data.fullMessage.context);
                  storedBeforeReasoning.push(
                    instance
                      .getState()
                      .messages.find(({ id }) => id === messageID)?.context
                  );
                } else {
                  event.data.fullMessage.context = {
                    ...(event.data.fullMessage.context as Record<
                      string,
                      unknown
                    >),
                    [name]: true,
                  };
                }
                handled.push(name);
              },
            });
          },
        },
      });
      await waitFor(() =>
        expect(handled).toEqual(['first', 'second', 'reasoning'])
      );
      await pause();
      expect(
        slots.every((slot) => typeof slot === 'string' && slot.length > 0)
      ).toBe(true);
      expect(storedBeforeReasoning).toEqual([{ first: true, second: true }]);
      expect(reasoningContexts).toEqual([{ first: true, second: true }]);
      expect(
        second.instance.getState().messages.find(({ id }) => id === messageID)
          ?.context
      ).toEqual({ first: true, second: true });
    } finally {
      first.remove();
      second?.remove();
    }
  });

  it('keeps full-response refires readonly after a remount', async () => {
    const messageID = 'between-mounts-readonly';
    const properties = {
      namespace: 'contract-slotless-refire-readonly',
      messaging: { skipWelcome: true },
      lifecycle: { reuseInstance: true, releaseGraceMs: 2000 },
    };
    const first = await contractElement('cds-aichat-container', { properties });
    const frozen: boolean[] = [];
    let second: Awaited<ReturnType<typeof contractElement>>;
    try {
      await act(async () => first.remove());
      await pause();
      await act(() =>
        first.instance.messaging.addMessage({
          ...responseOf(messageID, [
            userDefinedItem('readonly', { name: 'readonly' }),
          ]),
          context: {},
          message_options: {
            reasoning: {
              content: [
                userDefinedItem('readonly-reasoning', { name: 'reasoning' }),
              ],
            },
          },
        })
      );
      second = await contractElement('cds-aichat-container', {
        properties: {
          ...properties,
          onBeforeRender: (instance: ChatInstance) => {
            instance.on({
              type: BusEventType.USER_DEFINED_RESPONSE,
              handler: (event: BusEventUserDefinedResponse) => {
                if (
                  event.data.fullMessage.id === messageID &&
                  event.data.slot
                ) {
                  frozen.push(Object.isFrozen(event.data.fullMessage));
                }
              },
            });
          },
        },
      });
      await waitFor(() => expect(frozen).toEqual([true, true]));
      expect(
        second.instance.getState().messages.find(({ id }) => id === messageID)
          ?.context
      ).toEqual({});
    } finally {
      first.remove();
      second?.remove();
    }
  });
});

// @covers config.lifecycle.reuseInstance config.lifecycle.releaseGraceMs
// @covers event.userDefinedResponse instance.on instance.messaging.addMessage
describe('a mount removed while it fires the responses its chat missed', () => {
  contractSetup();

  interface Fired {
    id: string;
    slot: string | undefined;
    phase: string;
  }

  /**
   * Releases a chat, adds two user-defined responses while no mount holds it,
   * and mounts it again with the first response's handler held, so the mount
   * is part way through firing them again. One handler, added through the
   * chat's instance, records each event with the phase the test is in.
   */
  async function heldPartWay(namespace: string) {
    const properties = {
      namespace,
      openChatByDefault: true,
      messaging: { skipWelcome: true },
      lifecycle: { reuseInstance: true, releaseGraceMs: 2000 },
    };
    const first = await contractElement('cds-aichat-container', {
      properties,
    });
    const hold = deferred();
    const started = deferred();
    const fired: Fired[] = [];
    const state = { phase: 'first' };
    first.instance.on({
      type: BusEventType.USER_DEFINED_RESPONSE,
      handler: async (event: BusEventUserDefinedResponse) => {
        const id = event.data.fullMessage.id;
        fired.push({ id, slot: event.data.slot, phase: state.phase });
        if (id === 'missed-1' && event.data.slot && state.phase === 'held') {
          started.resolve();
          await hold.promise;
        }
      },
    });
    await act(async () => first.remove());
    await pause();
    state.phase = 'away';
    await act(() =>
      first.instance.messaging.addMessage(
        responseOf('missed-1', [userDefinedItem('missed-1-item', { n: 1 })])
      )
    );
    await act(() =>
      first.instance.messaging.addMessage(
        responseOf('missed-2', [userDefinedItem('missed-2-item', { n: 2 })])
      )
    );
    state.phase = 'held';
    const second = await contractElement('cds-aichat-container', {
      properties,
    });
    await started.promise;
    await act(async () => second.remove());
    await pause();
    const mountAgain = () =>
      contractElement('cds-aichat-container', { properties });
    return { fired, hold, state, mountAgain };
  }

  const slotted = (fired: Fired[], phase: string) =>
    fired
      .filter((event) => event.phase === phase && event.slot)
      .map(({ id }) => id);

  it('leaves the rest for the mount that adopts the chat next', async () => {
    const { fired, hold, state, mountAgain } = await heldPartWay(
      'contract-slotless-refire-adopted'
    );
    // Events that fire while no mount holds the chat carry no slot.
    expect(fired.filter(({ phase }) => phase === 'away')).toEqual([
      { id: 'missed-1', slot: undefined, phase: 'away' },
      { id: 'missed-2', slot: undefined, phase: 'away' },
    ]);

    state.phase = 'adopted';
    const third = await mountAgain();
    await act(async () => hold.resolve());
    await waitFor(() =>
      expect(slotted(fired, 'adopted')).toEqual(['missed-1', 'missed-2'])
    );
    await pause();
    expect(slotted(fired, 'adopted')).toEqual(['missed-1', 'missed-2']);
    third.remove();
  });

  it('fires nothing more while no mount holds the chat', async () => {
    const { fired, hold, state, mountAgain } = await heldPartWay(
      'contract-slotless-refire-released'
    );
    state.phase = 'released';
    await act(async () => hold.resolve());
    await pause();
    expect(fired.filter(({ phase }) => phase === 'released')).toEqual([]);

    state.phase = 'adopted';
    const third = await mountAgain();
    await waitFor(() =>
      expect(slotted(fired, 'adopted')).toEqual(['missed-2'])
    );
    third.remove();
  });
});
