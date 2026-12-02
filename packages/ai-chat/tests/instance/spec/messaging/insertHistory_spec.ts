/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';

import {
  getChatShadowRoot,
  createBaseConfig,
  itemFlagsFor,
  itemsWithOptionSelected,
  renderChatAndGetInstance,
  renderChatAndGetInstanceWithStore,
  setupBeforeEach,
  setupAfterEach,
} from '../../../test_helpers';
import { BusEventType } from '../../../../src/types/events/eventBusTypes';
import {
  ButtonItemType,
  MessageRequest,
  MessageResponseTypes,
  OptionItemPreference,
  SelectionDisplay,
} from '../../../../src/types/messaging/Messages';
import { HistoryItem } from '../../../../src/types/messaging/History';
import type { LocalMessageItem } from '../../../../src/types/messaging/LocalMessageItem';

async function expectRequestSender(text: string, sender: string) {
  await waitFor(() => {
    const messages = Array.from(
      getChatShadowRoot().querySelectorAll('.cds-aichat--message--request')
    );
    const index = messages.findIndex((element) =>
      element
        .querySelector('cds-aichat-markdown')
        ?.shadowRoot?.textContent.includes(text)
    );
    expect(index).toBeGreaterThanOrEqual(0);
    const message = messages[index];
    let byline = message.querySelector('cds-aichat-message-byline') as any;
    if (!byline) {
      const isNamed = message.classList.contains(
        'cds-aichat--message--named-request'
      );
      const prevMessage = index > 0 ? messages[index - 1] : null;
      const prevIsNamed = prevMessage?.classList.contains(
        'cds-aichat--message--named-request'
      );
      if (!isNamed && prevMessage && !prevIsNamed) {
        for (let i = index - 1; i >= 0; i--) {
          const prev = messages[i].querySelector(
            'cds-aichat-message-byline'
          ) as any;
          if (prev) {
            byline = prev;
            break;
          }
        }
      }
    }
    expect(byline).toBeTruthy();
    const labelText =
      byline?.shadowRoot?.querySelector('.cds-aichat-message-byline__label')
        ?.textContent ?? '';
    expect(labelText).toMatch(new RegExp(`^${sender} `));
  });
}

describe('ChatInstance.messaging.insertHistory', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  it('preserves sender metadata through a stored history JSON round-trip', async () => {
    const profile = {
      id: 'jane',
      nickname: 'Jane Doe',
      profile_picture_url: 'https://example.com/jane.png',
    };
    const first = await renderChatAndGetInstanceWithStore(createBaseConfig());
    await first.instance.messaging.insertHistory([
      {
        message: {
          id: 'sender-round-trip',
          input: { text: 'Original request' },
          history: { user_profile: profile },
        },
        time: '2024-01-01T12:00:00.000Z',
      },
    ]);
    const stored = first.store.getState().allMessagesByID[
      'sender-round-trip'
    ] as MessageRequest;
    expect(stored.history.user_profile).toEqual(profile);
    const replay: HistoryItem[] = JSON.parse(
      JSON.stringify([{ message: stored, time: '2024-01-01T12:00:00.000Z' }])
    );
    setupAfterEach();
    const second = await renderChatAndGetInstanceWithStore(createBaseConfig());
    await act(async () => {
      await second.instance.messaging.insertHistory(replay);
    });
    const replayed = second.store.getState().allMessagesByID[
      'sender-round-trip'
    ] as MessageRequest;
    expect(replayed.history.user_profile).toEqual(profile);
    await expectRequestSender('Original request', 'Jane Doe');
  });

  it('supports repeated viewer normalization without changing canonical host sender records', async () => {
    const canonical: HistoryItem[] = ['jane', 'viewer'].map((id) => ({
      message: {
        id: `canonical-${id}`,
        input: { text: `Canonical ${id} request` },
        history: {
          user_profile: { id, nickname: id === 'jane' ? 'Jane Doe' : 'Viewer' },
        },
      },
      time: '2024-01-01T12:00:00.000Z',
    }));
    const original = JSON.parse(JSON.stringify(canonical));
    for (const viewerID of ['viewer', 'jane']) {
      setupAfterEach();
      const presentation = canonical.map((item) => {
        const message = item.message as MessageRequest;
        return {
          ...item,
          message: {
            ...message,
            history: {
              ...message.history,
              user_profile:
                message.history.user_profile.id === viewerID
                  ? undefined
                  : message.history.user_profile,
            },
          },
        };
      });
      const { instance, store } =
        await renderChatAndGetInstanceWithStore(createBaseConfig());
      await act(async () => {
        await instance.messaging.insertHistory(presentation);
      });
      for (const senderID of ['jane', 'viewer']) {
        const stored = store.getState().allMessagesByID[
          `canonical-${senderID}`
        ] as MessageRequest;
        expect(stored.history.user_profile?.id).toBe(
          senderID === viewerID ? undefined : senderID
        );
        const actorName = { jane: 'Jane Doe', viewer: 'Viewer' }[senderID];
        await expectRequestSender(
          `Canonical ${senderID} request`,
          senderID === viewerID ? 'You' : actorName
        );
      }
      await act(async () => {
        await instance.send({
          id: `new-${viewerID}`,
          input: { text: 'New viewer request' },
        });
      });
      const fresh = store.getState().allMessagesByID[
        `new-${viewerID}`
      ] as MessageRequest;
      expect(fresh.history?.user_profile).toBeUndefined();
      await expectRequestSender('New viewer request', 'You');
    }
    expect(canonical).toEqual(original);
  });

  it('should have insertHistory method available', async () => {
    const config = createBaseConfig();
    const instance = await renderChatAndGetInstance(config);

    expect(typeof instance.messaging.insertHistory).toBe('function');
  });

  it('should accept array of history items', async () => {
    const config = createBaseConfig();
    const instance = await renderChatAndGetInstance(config);

    const historyItems: HistoryItem[] = [
      {
        message: {
          id: 'hist-1',
          output: {
            generic: [
              {
                response_type: MessageResponseTypes.TEXT,
                text: 'Assistant response',
              },
            ],
          },
        },
        time: '2024-01-01T00:00:00.000Z',
      },
    ];

    await expect(
      instance.messaging.insertHistory(historyItems)
    ).resolves.not.toThrow();
  });

  it('should accept empty history array', async () => {
    const config = createBaseConfig();
    const instance = await renderChatAndGetInstance(config);

    await expect(instance.messaging.insertHistory([])).resolves.not.toThrow();
  });

  it('should return a Promise', async () => {
    const config = createBaseConfig();
    const instance = await renderChatAndGetInstance(config);

    const result = instance.messaging.insertHistory([]);
    expect(result).toBeInstanceOf(Promise);
  });

  describe('Redux state updates', () => {
    it('should add history messages to allMessagesByID in Redux store', async () => {
      const config = createBaseConfig();
      const { instance, store } =
        await renderChatAndGetInstanceWithStore(config);

      const historyItems: HistoryItem[] = [
        {
          message: {
            id: 'history-msg-1',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'First bot response',
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
        {
          message: {
            id: 'history-msg-2',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Second bot response',
                },
              ],
            },
          },
          time: '2024-01-01T00:01:00.000Z',
        },
      ];

      const initialState = store.getState();
      const initialMessageCount = Object.keys(
        initialState.allMessagesByID
      ).length;

      await instance.messaging.insertHistory(historyItems);

      const updatedState = store.getState();
      const updatedMessageCount = Object.keys(
        updatedState.allMessagesByID
      ).length;

      // Should have added both request and response messages
      expect(updatedMessageCount).toBeGreaterThan(initialMessageCount);

      // Check specific messages exist
      expect(updatedState.allMessagesByID['history-msg-1']).toBeDefined();
      expect(updatedState.allMessagesByID['history-msg-2']).toBeDefined();
    });

    it('should add history message items to allMessageItemsByID', async () => {
      const config = createBaseConfig();
      const { instance, store } =
        await renderChatAndGetInstanceWithStore(config);

      const historyItems: HistoryItem[] = [
        {
          message: {
            id: 'history-item-1',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Test history response',
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
      ];

      const initialState = store.getState();
      const initialItemCount = Object.keys(
        initialState.allMessageItemsByID
      ).length;

      await instance.messaging.insertHistory(historyItems);

      const updatedState = store.getState();
      const updatedItemCount = Object.keys(
        updatedState.allMessageItemsByID
      ).length;

      expect(updatedItemCount).toBeGreaterThan(initialItemCount);

      // Find message items related to our history
      const messageItems = Object.values(updatedState.allMessageItemsByID);
      const historyMessageItems = messageItems.filter(
        (item) => item.fullMessageID === 'history-item-1'
      );

      expect(historyMessageItems.length).toBeGreaterThan(0);
    });

    it('should maintain message order (history messages before current)', async () => {
      const config = createBaseConfig();
      const { instance, store } =
        await renderChatAndGetInstanceWithStore(config);

      // First add a current message
      await instance.messaging.addMessage({
        id: 'current-msg',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.TEXT,
              text: 'Current message',
            },
          ],
        },
      });

      const stateAfterCurrent = store.getState();
      const currentMessageIDs = [
        ...stateAfterCurrent.assistantMessageState.messageIDs,
      ];
      const currentLocalIDs = [
        ...stateAfterCurrent.assistantMessageState.localMessageIDs,
      ];

      // Then insert history
      const historyItems: HistoryItem[] = [
        {
          message: {
            id: 'history-old-msg',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Old bot response',
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
      ];

      await instance.messaging.insertHistory(historyItems);

      const finalState = store.getState();

      // History message IDs should come before current message IDs
      const finalMessageIDs = finalState.assistantMessageState.messageIDs;
      const finalLocalIDs = finalState.assistantMessageState.localMessageIDs;

      expect(finalMessageIDs.length).toBeGreaterThan(currentMessageIDs.length);
      expect(finalLocalIDs.length).toBeGreaterThan(currentLocalIDs.length);

      // Current message IDs should be at the end (preserved order)
      const currentIDsInFinal = finalMessageIDs.slice(
        -currentMessageIDs.length
      );
      expect(currentIDsInFinal).toEqual(currentMessageIDs);
    });

    it('should handle empty history array without errors', async () => {
      const config = createBaseConfig();
      const { instance, store } =
        await renderChatAndGetInstanceWithStore(config);

      const initialState = store.getState();
      const initialMessageCount = Object.keys(
        initialState.allMessagesByID
      ).length;
      const initialItemCount = Object.keys(
        initialState.allMessageItemsByID
      ).length;

      await instance.messaging.insertHistory([]);

      const updatedState = store.getState();
      const updatedMessageCount = Object.keys(
        updatedState.allMessagesByID
      ).length;
      const updatedItemCount = Object.keys(
        updatedState.allMessageItemsByID
      ).length;

      // Should not change state
      expect(updatedMessageCount).toBe(initialMessageCount);
      expect(updatedItemCount).toBe(initialItemCount);
    });

    it('should preserve existing messages when inserting history', async () => {
      const config = createBaseConfig();
      const { instance, store } =
        await renderChatAndGetInstanceWithStore(config);

      // Add an existing message first
      await instance.messaging.addMessage({
        id: 'existing-msg',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.TEXT,
              text: 'Existing message',
            },
          ],
        },
      });

      const stateAfterExisting = store.getState();
      const existingMessageKeys = Object.keys(
        stateAfterExisting.allMessagesByID
      );

      // Insert history
      await instance.messaging.insertHistory([
        {
          message: {
            id: 'new-history-msg',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'History output',
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
      ]);

      const finalState = store.getState();

      // All existing messages should still be present
      existingMessageKeys.forEach((key) => {
        expect(finalState.allMessagesByID[key]).toBeDefined();
      });

      // New history message should also be present
      expect(finalState.allMessagesByID['new-history-msg']).toBeDefined();
    });
  });

  describe('Event bus integration', () => {
    it('should fire history:begin and history:end events', async () => {
      const config = createBaseConfig();
      const { instance } = await renderChatAndGetInstanceWithStore(config);

      const historyBeginHandler = jest.fn();
      const historyEndHandler = jest.fn();

      instance.on([
        { type: BusEventType.HISTORY_BEGIN, handler: historyBeginHandler },
        { type: BusEventType.HISTORY_END, handler: historyEndHandler },
      ]);

      const historyItems: HistoryItem[] = [
        {
          message: {
            id: 'event-test-msg',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Event test output',
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
      ];

      await instance.messaging.insertHistory(historyItems);

      expect(historyBeginHandler).toHaveBeenCalledTimes(1);
      expect(historyEndHandler).toHaveBeenCalledTimes(1);

      // Verify event data structure
      const beginCall = historyBeginHandler.mock.calls[0][0];
      const endCall = historyEndHandler.mock.calls[0][0];

      expect(beginCall.type).toBe(BusEventType.HISTORY_BEGIN);
      expect(beginCall.messages).toBeDefined();

      expect(endCall.type).toBe(BusEventType.HISTORY_END);
      expect(endCall.messages).toBeDefined();
    });

    it('should fire events in correct order (begin before end)', async () => {
      const config = createBaseConfig();
      const { instance } = await renderChatAndGetInstanceWithStore(config);

      const eventOrder: string[] = [];

      const historyBeginHandler = jest.fn(() => {
        eventOrder.push('history:begin');
      });

      const historyEndHandler = jest.fn(() => {
        eventOrder.push('history:end');
      });

      instance.on([
        { type: BusEventType.HISTORY_BEGIN, handler: historyBeginHandler },
        { type: BusEventType.HISTORY_END, handler: historyEndHandler },
      ]);

      await instance.messaging.insertHistory([
        {
          message: {
            id: 'order-test-msg',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Order test response',
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
      ]);

      expect(eventOrder).toEqual(['history:begin', 'history:end']);
    });

    it('should not fire events for empty history', async () => {
      const config = createBaseConfig();
      const { instance } = await renderChatAndGetInstanceWithStore(config);

      const historyBeginHandler = jest.fn();
      const historyEndHandler = jest.fn();

      instance.on([
        { type: BusEventType.HISTORY_BEGIN, handler: historyBeginHandler },
        { type: BusEventType.HISTORY_END, handler: historyEndHandler },
      ]);

      await instance.messaging.insertHistory([]);

      // No events should be fired when there's no actual history
      expect(historyBeginHandler).toHaveBeenCalledTimes(0);
      expect(historyEndHandler).toHaveBeenCalledTimes(0);
    });

    it('should include history data in events', async () => {
      const config = createBaseConfig();
      const { instance } = await renderChatAndGetInstanceWithStore(config);

      const historyBeginHandler = jest.fn();
      const historyEndHandler = jest.fn();

      instance.on([
        { type: BusEventType.HISTORY_BEGIN, handler: historyBeginHandler },
        { type: BusEventType.HISTORY_END, handler: historyEndHandler },
      ]);

      const historyItems: HistoryItem[] = [
        {
          message: {
            id: 'data-test-msg',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Data test output',
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
      ];

      await instance.messaging.insertHistory(historyItems);

      const beginCall = historyBeginHandler.mock.calls[0][0];
      const endCall = historyEndHandler.mock.calls[0][0];

      // Events should contain the history messages
      expect(beginCall.messages).toBeDefined();
      expect(endCall.messages).toBeDefined();

      // The messages should contain information about the history being loaded
      expect(Array.isArray(beginCall.messages)).toBe(true);
      expect(Array.isArray(endCall.messages)).toBe(true);
    });

    it('should handle multiple history insertions', async () => {
      const config = createBaseConfig();
      const { instance } = await renderChatAndGetInstanceWithStore(config);

      const historyBeginHandler = jest.fn();
      const historyEndHandler = jest.fn();

      instance.on([
        { type: BusEventType.HISTORY_BEGIN, handler: historyBeginHandler },
        { type: BusEventType.HISTORY_END, handler: historyEndHandler },
      ]);

      // Insert first batch
      await instance.messaging.insertHistory([
        {
          message: {
            id: 'multi-test-msg-1',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'First response',
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
      ]);

      // Insert second batch
      await instance.messaging.insertHistory([
        {
          message: {
            id: 'multi-test-msg-2',
            output: {
              generic: [
                {
                  response_type: MessageResponseTypes.TEXT,
                  text: 'Second response',
                },
              ],
            },
          },
          time: '2024-01-01T00:01:00.000Z',
        },
      ]);

      // Each insertion should fire both events
      expect(historyBeginHandler).toHaveBeenCalledTimes(2);
      expect(historyEndHandler).toHaveBeenCalledTimes(2);
    });
  });

  describe('choice selection restoration', () => {
    it.each([true, undefined])(
      'restores the matching option group with is_choice_request=%s',
      async (is_choice_request) => {
        const { instance, store } =
          await renderChatAndGetInstanceWithStore(createBaseConfig());
        const historyItems: HistoryItem[] = [
          {
            message: {
              id: 'choice-response',
              output: {
                generic: [
                  {
                    response_type: MessageResponseTypes.OPTION,
                    preference: OptionItemPreference.BUTTON,
                    options: [
                      { label: '', value: { input: { text: '' } } },
                      {
                        label: 'Same label',
                        value: { input: { text: 'first' } },
                      },
                    ],
                  },
                  {
                    response_type: MessageResponseTypes.OPTION,
                    preference: OptionItemPreference.DROPDOWN,
                    options: [
                      {
                        label: 'Different control text',
                        selection_display: SelectionDisplay.INPUT_TEXT,
                        value: { input: { text: 'second' } },
                      },
                    ],
                  },
                ],
              },
            },
            time: '2024-01-01T00:00:00.000Z',
          },
          {
            message: {
              id: 'choice-request',
              input: { text: 'second' },
              history: {
                label: 'second',
                related_message_id: 'choice-response',
                is_choice_request,
                silent: true,
              },
            },
            time: '2024-01-01T00:00:01.000Z',
          },
        ];

        await instance.messaging.insertHistory(
          JSON.parse(JSON.stringify(historyItems))
        );

        const groups = Object.values(
          store.getState().allMessageItemsByID
        ).filter(
          (item) =>
            item.fullMessageID === 'choice-response' &&
            item.item.response_type === MessageResponseTypes.OPTION
        );
        const optionSelected = (local: LocalMessageItem) =>
          itemFlagsFor(store.getState(), local.ui_state.id)?.optionSelected;
        expect(groups).toHaveLength(2);
        expect(optionSelected(groups[0])).toBeUndefined();
        expect(optionSelected(groups[1])?.id).toBe('choice-request');
        expect(optionSelected(groups[1])?.history.is_choice_request).toBe(
          is_choice_request
        );
        expect(itemsWithOptionSelected(store.getState())).toHaveLength(1);
      }
    );

    it('restores a legacy unmarked post-back from top-level, body, and footer choices', async () => {
      const { instance, store } =
        await renderChatAndGetInstanceWithStore(createBaseConfig());
      const postBack = (label: string, text: string) => ({
        response_type: MessageResponseTypes.BUTTON,
        button_type: ButtonItemType.POST_BACK,
        label,
        value: { input: { text } },
      });
      const historyItems: HistoryItem[] = [
        {
          message: {
            id: 'button-response',
            output: {
              generic: [
                postBack('Top level', 'top'),
                {
                  response_type: MessageResponseTypes.BUTTON,
                  button_type: ButtonItemType.SHOW_PANEL,
                  label: 'Open panel',
                  panel: {
                    body: [postBack('Body choice', 'body')],
                    footer: [postBack('Footer choice', 'footer')],
                  },
                },
              ],
            },
          },
          time: '2024-01-01T00:00:00.000Z',
        },
        {
          message: {
            id: 'button-request',
            input: { text: 'rewritten by pre-send' },
            history: {
              label: 'Footer choice',
              related_message_id: 'button-response',
            },
          },
          time: '2024-01-01T00:00:01.000Z',
        },
      ];

      await instance.messaging.insertHistory(historyItems);

      const selected = itemsWithOptionSelected(store.getState());
      expect(selected).toHaveLength(1);
      expect((selected[0].local.item as any).label).toBe('Footer choice');
      expect(selected[0].optionSelected?.id).toBe('button-request');
    });
  });
});
