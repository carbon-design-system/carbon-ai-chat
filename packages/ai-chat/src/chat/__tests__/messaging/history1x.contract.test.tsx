/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { act, waitFor } from '@testing-library/react';
import cloneDeep from 'lodash-es/cloneDeep.js';

import {
  BusEventHistoryBegin,
  BusEventType,
  ChatInstance,
  GenericItem,
  HistoryItem,
  MessageResponse,
  MessageResponseTypes,
  PageObjectId,
  PublicConfig,
  SystemMessageItem,
} from '../../../aiChatEntry';
import backend from '../../../sdk/__tests__/fixtures/history-1x/backend.json';
import receive from '../../../sdk/__tests__/fixtures/history-1x/receive.json';
import stateMessages from '../../../sdk/__tests__/fixtures/history-1x/state-messages.json';
import {
  contractChat,
  contractSetup,
  flatChildren,
  getByTestId,
  shownText,
} from '../helpers/contract';

const FIXTURES: Array<[string, HistoryItem[]]> = [
  ['state-messages', stateMessages as unknown as HistoryItem[]],
  ['receive', receive as unknown as HistoryItem[]],
  ['backend', backend as unknown as HistoryItem[]],
];

const GUIDE = 'Load history saved by a 1.x chat';

/** Every `cds-aichat-system-message` on the page, through open shadow roots. */
function systemMessages(root: ParentNode = document): Element[] {
  return Array.from(root.querySelectorAll('*')).flatMap((element) => [
    ...(element.localName === 'cds-aichat-system-message' ? [element] : []),
    ...(element.shadowRoot ? systemMessages(element.shadowRoot) : []),
  ]);
}

function systemMessage(title: string): Element | undefined {
  return systemMessages().find(
    (element) => element.textContent.trim() === title
  );
}

/** The elements in the user bubble that shows this text, in the tree a user sees. */
function bubbleElements(text: RegExp): Element[] {
  const within = (node: Node): Element[] => [
    ...(node instanceof Element ? [node] : []),
    ...flatChildren(node).flatMap(within),
  ];
  const bubble = within(getByTestId(PageObjectId.MAIN_PANEL)).find(
    (element) =>
      element.getAttribute('role') === 'heading' &&
      text.test(shownText(element))
  );
  return bubble ? within(bubble) : [];
}

/** The top-level items of each response in the fixture. */
function topLevelItems(fixture: HistoryItem[]): GenericItem[] {
  return fixture.flatMap(
    ({ message }) => (message as MessageResponse).output?.generic ?? []
  );
}

const warnings = () =>
  vi.mocked(console.warn).mock.calls.map(([text]) => String(text));

const historyWarnings = () =>
  warnings().filter((text) => text.includes(GUIDE) || text.includes('3.0'));

/** Mounts an open chat with no welcome. */
async function mount(config: Partial<PublicConfig> = {}) {
  const { instance } = await contractChat({
    ...config,
    openChatByDefault: true,
    messaging: { skipWelcome: true, ...config.messaging },
  });
  return instance;
}

/** Mounts an open chat that loads the fixture, and waits for it to load. */
async function load(
  fixture: HistoryItem[],
  config: Partial<PublicConfig> = {}
) {
  const instance = await mount({
    ...config,
    messaging: { customLoadHistory: async () => fixture },
  });
  await waitFor(() =>
    expect(instance.state.get().messages.length).toBeGreaterThan(0)
  );
  return instance;
}

const insert = (instance: ChatInstance, fixture: HistoryItem[]) =>
  act(() => instance.messaging.insertHistory(fixture));

// @covers config.messaging.customLoadHistory instance.messaging.insertHistory
// @covers event.history:begin state.messages
describe('history saved by a 1.x chat', () => {
  contractSetup();

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(FIXTURES)(
    'loads the %s fixture with no error, leaving it as it was',
    async (_name, fixture) => {
      const before = cloneDeep(fixture);
      const onError = vi.fn();
      vi.mocked(console.error).mockClear();
      const instance = await load(fixture, { onError });
      expect(instance.state.get().messages.length).toBeGreaterThan(0);
      expect(onError).not.toHaveBeenCalled();
      // The nested-item filter reports the dropped nested date, as 1.x did; nothing else.
      expect(vi.mocked(console.error).mock.calls).toEqual([
        [
          '[Chat] The "card" response type does not support "date" in "body" array.',
        ],
      ]);
      expect(fixture).toEqual(before);
      fixture.forEach((item) =>
        expect(Object.isFrozen(item.message)).toBe(false)
      );
    }
  );

  it.each(FIXTURES)(
    "hands the %s fixture's top-level date item to the custom renderer with its data",
    async (_name, fixture) => {
      const savedDate = topLevelItems(fixture).find(
        (item) => (item.response_type as string) === 'date'
      );
      expect(savedDate).toBeDefined();
      const render = vi.fn((_state: unknown): null => null);
      await load(fixture, { renderUserDefinedResponse: render } as never);
      await waitFor(() =>
        expect(
          render.mock.calls.map(
            ([state]) => (state as { messageItem: GenericItem }).messageItem
          )
        ).toContainEqual(savedDate)
      );
    }
  );

  it.each([FIXTURES[0], FIXTURES[2]])(
    "draws the %s fixture's agent note as a divider, and a default note without one",
    async (_name, fixture) => {
      await load(fixture);
      await waitFor(() =>
        expect(systemMessage('An agent joined the chat')).toBeDefined()
      );
      expect(
        systemMessage('An agent joined the chat').hasAttribute('divider')
      ).toBe(true);
      expect(systemMessage('Chat transferred').hasAttribute('divider')).toBe(
        false
      );
    }
  );

  it('shows id-less items once when they are inserted twice', async () => {
    const instance = await mount();
    await insert(instance, backend as unknown as HistoryItem[]);
    const count = instance.state.get().messages.length;
    expect(count).toBeGreaterThan(0);
    await insert(instance, backend as unknown as HistoryItem[]);
    expect(instance.state.get().messages).toHaveLength(count);
  });

  it('hands a history:begin handler the converted note', async () => {
    const instance = await mount();
    const variants: unknown[] = [];
    instance.on({
      type: BusEventType.HISTORY_BEGIN,
      handler: (event: BusEventHistoryBegin) => {
        event.messages.forEach((message) => {
          (message as MessageResponse).output?.generic?.forEach((item) => {
            if (item.response_type === MessageResponseTypes.SYSTEM) {
              variants.push((item as SystemMessageItem).variant);
            }
          });
        });
      },
    });
    await insert(instance, stateMessages as unknown as HistoryItem[]);
    expect(variants).toContain('divider');
    expect(variants).not.toContain('agent');
  });

  it('draws a line break a 1.x user typed as a line break, not a gap', async () => {
    const line = (text: string) => ({
      type: 'paragraph',
      content: [{ type: 'text', text }],
    });
    const instance = await mount();
    await insert(instance, [
      {
        message: {
          id: 'typed',
          input: {
            text: 'Line one\nLine two',
            display_content: {
              type: 'doc',
              content: [line('Line one'), line('Line two')],
            },
          },
        },
        time: '2024-01-01T00:00:00.000Z',
      },
    ]);

    expect(instance.state.get().messages[0]).toMatchObject({
      input: {
        text: 'Line one\nLine two',
        display_content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'text', text: 'Line one' },
                { type: 'hardBreak' },
                { type: 'text', text: 'Line two' },
              ],
            },
          ],
        },
      },
    });
    const drawn = (name: string) =>
      bubbleElements(/Line one\s*Line two/).filter(
        (element) => element.localName === name
      );
    await waitFor(() => expect(drawn('br')).toHaveLength(1));
    expect(drawn('p')).toHaveLength(1);
  });

  describe('in a development build', () => {
    it('warns once per chat that it converted 1.x history, naming the helper', async () => {
      const instance = await mount();
      vi.mocked(console.warn).mockClear();
      await insert(instance, stateMessages as unknown as HistoryItem[]);
      const converted = () =>
        warnings().filter((text) => text.includes('migrateHistoryFrom1x'));
      expect(converted()).toHaveLength(1);
      expect(converted()[0]).toContain('3.0');
      expect(converted()[0]).toContain(GUIDE);

      await insert(instance, stateMessages as unknown as HistoryItem[]);
      await act(() =>
        instance.messaging.addMessage({
          id: 'live-note',
          output: {
            generic: [
              {
                response_type: MessageResponseTypes.SYSTEM,
                title: 'Agent left',
                variant: 'agent',
              } as unknown as GenericItem,
            ],
          },
        })
      );
      expect(converted()).toHaveLength(1);

      const second = await mount();
      await insert(second, stateMessages as unknown as HistoryItem[]);
      expect(converted()).toHaveLength(2);
    });

    it('warns once when 2.0 history has messages with no id', async () => {
      const instance = await mount();
      vi.mocked(console.warn).mockClear();
      const noID = (text: string): HistoryItem => ({
        message: {
          output: {
            generic: [{ response_type: MessageResponseTypes.TEXT, text }],
          },
        },
        time: '2024-01-01T00:00:00.000Z',
      });
      await insert(instance, [noID('one'), noID('two')]);
      expect(
        warnings().filter((text) => text.includes('migrateHistoryFrom1x'))
      ).toHaveLength(1);
    });

    it('warns once per chat about each lossy 1.x shape', async () => {
      const instance = await mount();
      vi.mocked(console.warn).mockClear();
      await insert(instance, stateMessages as unknown as HistoryItem[]);
      const lossy = () =>
        historyWarnings().filter(
          (text) => !text.includes('migrateHistoryFrom1x')
        );
      const shapes = [
        '"date" item went',
        '"date" item inside',
        '"pause"',
        'chain_of_thought',
        'ai_enabled',
      ];
      expect(lossy()).toHaveLength(shapes.length);
      shapes.forEach((shape) => {
        expect(lossy().filter((text) => text.includes(shape))).toHaveLength(1);
      });
      lossy().forEach((text) => expect(text).toContain(GUIDE));

      await insert(instance, stateMessages as unknown as HistoryItem[]);
      expect(lossy()).toHaveLength(shapes.length);
    });
  });

  it('prints neither warning in a production build, and still converts', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const instance = await mount();
    vi.mocked(console.warn).mockClear();
    await insert(instance, stateMessages as unknown as HistoryItem[]);
    expect(historyWarnings()).toEqual([]);
    await waitFor(() =>
      expect(
        systemMessage('An agent joined the chat').hasAttribute('divider')
      ).toBe(true)
    );
  });
});
