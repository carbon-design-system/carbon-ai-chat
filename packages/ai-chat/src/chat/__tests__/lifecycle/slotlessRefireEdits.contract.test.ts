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
} from '../../../aiChatEntry';
import {
  contractElement,
  contractSetup,
  deferred,
  pause,
  responseOf,
  userDefinedItem,
} from '../helpers/contract';

// @covers config.lifecycle.reuseInstance config.lifecycle.releaseGraceMs
// @covers event.userDefinedResponse instance.messaging.upsertMessage state.messages
// @covers instance.messaging.addMessage
describe('user-defined responses received between reusable mounts', () => {
  contractSetup();

  it('refires both responses to the next mount without waiting for a held handler, and ignores their edits', async () => {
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
    const handled: string[] = [];
    const editErrors: unknown[] = [];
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

      const handler = async (event: BusEventUserDefinedResponse) => {
        if (event.data.fullMessage.id !== messageID) {
          return;
        }
        const name = String(event.data.message.user_defined?.name);
        slots.push(event.data.slot);
        handled.push(name);
        if (name === 'first') {
          await releaseFirst.promise;
        }
        try {
          event.data.fullMessage.context = { [name]: true };
        } catch (error) {
          editErrors.push(error);
        }
      };
      second = await contractElement('cds-aichat-container', {
        properties: {
          ...properties,
          onBeforeRender: (instance: ChatInstance) => {
            instance.on({ type: BusEventType.USER_DEFINED_RESPONSE, handler });
          },
        },
      });
      await waitFor(() => expect(handled).toEqual(['first', 'second']));
      await act(async () => releaseFirst.resolve());
      await waitFor(() => expect(editErrors).toHaveLength(2));
      editErrors.forEach((error) => expect(error).toBeInstanceOf(TypeError));

      expect(slots).toHaveLength(2);
      expect(
        slots.every((slot) => typeof slot === 'string' && slot.length > 0)
      ).toBe(true);
      expect(
        second.instance.getState().messages.find(({ id }) => id === messageID)
          ?.context
      ).toEqual({});
    } finally {
      releaseFirst.resolve();
      first.remove();
      second?.remove();
    }
  });

  it('refires reasoning with the stored message after the output items, untouched by their handlers', async () => {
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
              handler: (event: BusEventUserDefinedResponse) => {
                if (event.data.fullMessage.id !== messageID) {
                  return;
                }
                const name = String(event.data.message.user_defined?.name);
                slots.push(event.data.slot);
                if (name === 'reasoning') {
                  reasoningContexts.push(event.data.fullMessage.context);
                } else {
                  try {
                    event.data.fullMessage.context = { [name]: true };
                  } catch {
                    // The message is frozen, so the edit throws.
                  }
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
      expect(reasoningContexts).toEqual([{}]);
      expect(
        second.instance.getState().messages.find(({ id }) => id === messageID)
          ?.context
      ).toEqual({});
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
