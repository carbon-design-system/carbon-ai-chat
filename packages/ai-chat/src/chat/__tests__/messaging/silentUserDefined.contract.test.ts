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
  BusEventHistoryEnd,
  BusEventType,
  BusEventUserDefinedResponse,
  ChatInstance,
  GenericItem,
  HistoryItem,
  Message,
  MessageState,
  RenderUserDefinedState,
} from '../../../aiChatEntry';
import {
  ELEMENT_TAGS,
  EventRecorder,
  addChunk,
  contractChat,
  contractCustomElementChat,
  contractElement,
  contractSetup,
  finalChunk,
  partialUserDefined,
  pause,
  recordEvents,
  responseOf,
  userDefinedItem,
} from '../helpers/contract';

/** An item the chat never draws, and one that it draws. */
const SILENT = userDefinedItem('quiet', { silent: true, action: 'refresh' });
const SHOWN = userDefinedItem('shown', { text: 'Shown' });

const EVENTS = [
  BusEventType.CHUNK_USER_DEFINED_RESPONSE,
  BusEventType.USER_DEFINED_RESPONSE,
  BusEventType.HISTORY_BEGIN,
  BusEventType.HISTORY_END,
];

/** Mounts a host with these properties. `leave` takes it off the page. */
type Mount = (
  properties: Record<string, unknown>
) => Promise<{ instance: ChatInstance; leave: () => void }>;

const HOSTS: [string, Mount][] = [
  [
    'ChatContainer',
    async (properties) => {
      const { instance, unmount } = await contractChat(properties);
      return { instance, leave: unmount };
    },
  ],
  [
    'ChatCustomElement',
    async (properties) => {
      const { instance, unmount } = await contractCustomElementChat(properties);
      return { instance, leave: unmount };
    },
  ],
  ...ELEMENT_TAGS.map((tag): [string, Mount] => [
    tag,
    async (properties) => {
      const { instance, remove } = await contractElement(tag, { properties });
      return { instance, leave: remove };
    },
  ]),
];

interface Chat {
  instance: ChatInstance;
  leave: () => void;
  /** The events since before the chat loaded its history. */
  events: EventRecorder;
  /** The items `renderUserDefinedResponse` was called for. */
  rendered: () => unknown[];
}

async function openChat(mount: Mount, history?: HistoryItem[]): Promise<Chat> {
  const states: RenderUserDefinedState[] = [];
  let events: EventRecorder;
  const mounted = await mount({
    openChatByDefault: true,
    renderUserDefinedResponse: (state: RenderUserDefinedState): null => {
      states.push(state);
      return null;
    },
    onBeforeRender: (handed: ChatInstance) => {
      events = recordEvents(handed, EVENTS);
    },
    messaging: {
      skipWelcome: true,
      customSendMessage: (): void => undefined,
      ...(history ? { customLoadHistory: async () => history } : {}),
    },
  });
  return {
    ...mounted,
    events,
    rendered: () =>
      states.flatMap(({ partialItems = [], messageItem }) =>
        messageItem ? [...partialItems, messageItem] : partialItems
      ),
  };
}

const wholeEvents = (events: EventRecorder) =>
  events
    .of<BusEventUserDefinedResponse>(BusEventType.USER_DEFINED_RESPONSE)
    .map(({ data }) => data);

/** The message as an app's own storage gives it back. */
const savedMessage = (chat: Chat): Message =>
  JSON.parse(JSON.stringify(chat.instance.getState().messages[0]));

const addWhole = (chat: Chat) =>
  act(() =>
    chat.instance.messaging.addMessage(responseOf('r1', [SILENT, SHOWN]))
  );

const addStreamed = async ({ instance }: Chat) => {
  await addChunk(
    instance,
    partialUserDefined('r1', 'quiet', SILENT.user_defined)
  );
  await addChunk(instance, {
    streaming_metadata: { response_id: 'r1' },
    complete_item: SILENT,
  });
  await addChunk(instance, finalChunk('r1', [SILENT, SHOWN]));
};

// @covers event.userDefinedResponse event.chunk:userDefinedResponse
// @covers instance.messaging.addMessage instance.messaging.addMessageChunk
// @covers config.messaging.customLoadHistory event.history:end
// @covers react.ChatContainer.renderUserDefinedResponse
describe.each(HOSTS)('a silent user_defined item in %s', (_name, mount) => {
  contractSetup();

  it('fires chunk:userDefinedResponse per chunk, then one userDefinedResponse, all with no slot', async () => {
    const chat = await openChat(mount);
    await addStreamed(chat);
    expect(chat.events.types()).toEqual([
      'chunk:userDefinedResponse',
      'chunk:userDefinedResponse',
      'userDefinedResponse',
      'userDefinedResponse',
    ]);
    const slotOf = (index: number) =>
      (chat.events.events[index] as BusEventUserDefinedResponse).data.slot;
    expect([0, 1, 2].map(slotOf)).toEqual([undefined, undefined, undefined]);
    // The item that shows, in the same message, does get one.
    expect(slotOf(3)).toEqual(expect.any(String));
    await waitFor(() => expect(chat.rendered()).toContainEqual(SHOWN));
    expect(chat.rendered()).not.toContainEqual(SILENT);
  });

  it.each([
    ['whole', addWhole],
    ['streamed', addStreamed],
  ])(
    'fires userDefinedResponse again when history restores a %s message',
    async (_kind, add) => {
      const live = await openChat(mount);
      await add(live);
      const message = savedMessage(live);
      await act(async () => live.leave());

      const restored = await openChat(mount, [
        { message, time: '2024-01-01T00:00:00.000Z' },
      ]);
      await waitFor(() => expect(wholeEvents(restored.events)).toHaveLength(2));
      // `history:end` comes first, so a handler can tell a restored item from a new one.
      expect(restored.events.types()).toEqual([
        'history:begin',
        'history:end',
        'userDefinedResponse',
        'userDefinedResponse',
      ]);
      const [end] = restored.events.of<BusEventHistoryEnd>(
        BusEventType.HISTORY_END
      );
      expect(end.messages.map(({ id }) => id)).toEqual(['r1']);
      const [silent, shown] = wholeEvents(restored.events);
      expect(silent.message).toMatchObject(SILENT);
      expect(silent.fullMessage.id).toBe('r1');
      expect(silent.state).toBe(MessageState.COMPLETE);
      expect(silent.slot).toBeUndefined();
      expect(shown.slot).toEqual(expect.any(String));
      await waitFor(() => expect(restored.rendered()).not.toEqual([]));
      expect(
        restored
          .rendered()
          .map((item) => (item as GenericItem).user_defined?.silent)
      ).not.toContain(true);
    }
  );

  it('fires userDefinedResponse for insertHistory, after history:end', async () => {
    const chat = await openChat(mount);
    await act(() =>
      chat.instance.messaging.insertHistory([
        {
          message: responseOf('r1', [SILENT]),
          time: '2024-01-01T00:00:00.000Z',
        },
      ])
    );
    expect(chat.events.types()).toEqual([
      'history:begin',
      'history:end',
      'userDefinedResponse',
    ]);
    const [silent] = wholeEvents(chat.events);
    expect(silent.message).toMatchObject(SILENT);
    expect(silent.slot).toBeUndefined();
  });
});

// @covers event.userDefinedResponse config.lifecycle.reuseInstance
describe('a silent user_defined item between reusable mounts', () => {
  contractSetup();

  it.each(HOSTS)(
    'fires its event once, while %s is off the page',
    async (_name, mount) => {
      const properties = {
        namespace: 'contract-silent-between-mounts',
        openChatByDefault: true,
        messaging: { skipWelcome: true },
        lifecycle: { reuseInstance: true, releaseGraceMs: 5000 },
      };
      const first = await mount(properties);
      const events = recordEvents(first.instance, [
        BusEventType.USER_DEFINED_RESPONSE,
      ]);
      await act(async () => first.leave());
      await pause();
      await act(() =>
        first.instance.messaging.addMessage(responseOf('r1', [SILENT, SHOWN]))
      );
      expect(wholeEvents(events).map(({ slot }) => slot)).toEqual([
        undefined,
        undefined,
      ]);
      events.clear();

      const second = await mount(properties);
      // Only the item that shows fires again, now with its slot.
      await waitFor(() => expect(wholeEvents(events)).toHaveLength(1));
      await pause();
      expect(wholeEvents(events).map(({ message }) => message)).toEqual([
        expect.objectContaining({ user_defined: SHOWN.user_defined }),
      ]);
      expect(wholeEvents(events)[0].slot).toEqual(expect.any(String));
      await act(async () => second.leave());
    }
  );
});
