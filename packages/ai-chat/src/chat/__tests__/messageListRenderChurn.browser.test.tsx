/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * How much of the message list one streamed write renders. A write changes one
 * row, so it should render that row and no other, however long the transcript.
 *
 * Rows are counted through React's commit hook, the one React DevTools uses.
 * `react-dom` reads the hook once, when it loads, so the hook is installed
 * before any import runs.
 */

const commits = vi.hoisted(() => {
  /** React's flag for a fiber that rendered in this commit. */
  const PERFORMED_WORK = 1;
  const counter = { rows: 0, counting: false, commits: 0 };

  function nameOf(type: any): string | undefined {
    return type?.displayName ?? type?.render?.displayName ?? type?.render?.name;
  }

  function countRows(fiber: any) {
    const stack = [fiber];
    while (stack.length) {
      const node = stack.pop();
      if (nameOf(node.type) === 'MessageComponentConnector') {
        const rendered =
          !node.alternate || (node.flags & PERFORMED_WORK) === PERFORMED_WORK;
        if (rendered) {
          counter.rows += 1;
        }
      }
      // A subtree React reused without rendering keeps its child fibers, and
      // their flags are left over from an earlier commit. DevTools skips it
      // the same way.
      const reused = node.alternate && node.child === node.alternate.child;
      if (!reused) {
        for (let child = node.child; child; child = child.sibling) {
          stack.push(child);
        }
      }
    }
  }

  (globalThis as any).__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject: () => 1,
    checkDCE: () => {},
    onScheduleFiberRoot: () => {},
    onCommitFiberUnmount: () => {},
    onPostCommitFiberRoot: () => {},
    onCommitFiberRoot: (_id: number, root: any) => {
      if (counter.counting) {
        counter.commits += 1;
        countRows(root.current);
      }
    },
  };
  return counter;
});

import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

import '../ChatAppEntry';
import { ChatContainer } from '../../react/ChatContainer';
import { chatStore } from '../services/attachChatView';
import type { ChatInstance } from '../../types/instance/ChatInstance';
import type { PublicConfig } from '../../types/config/PublicConfig';
import type { HistoryItem } from '../../types/messaging/History';
import {
  MessageResponseTypes,
  type MessageResponse,
} from '../../types/messaging/Messages';
import { MessageState } from '../../types/config/MessagingConfig';
import { getChatShadowRoot } from './helpers/render';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const WRITES = 5;
const KINDS = ['addMessageChunk', 'upsertMessage'] as const;
type Kind = (typeof KINDS)[number];

function historyOf(count: number): HistoryItem[] {
  return Array.from({ length: count }, (_, index) => ({
    message: {
      id: `response-${index}`,
      output: {
        generic: [
          { response_type: MessageResponseTypes.TEXT, text: `a${index}` },
        ],
      },
    },
    time: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
  })) as HistoryItem[];
}

/** Listener calls the app store makes, and the dispatches that made them. */
interface ListenerCount {
  calls: number;
  dispatches: number;
}

/** Mount options. `strict` renders the chat in `React.StrictMode`. */
interface MountOptions {
  strict?: boolean;
}

async function mount(
  config: Partial<PublicConfig> = {},
  { strict = false }: MountOptions = {}
) {
  const host = document.createElement('div');
  host.style.height = '800px';
  document.body.appendChild(host);
  const root = createRoot(host);
  const listeners: ListenerCount = { calls: 0, dispatches: 0 };
  let instance: ChatInstance | null = null;
  let rendered = false;
  const chatElement = (props: Partial<PublicConfig>) =>
    React.createElement(ChatContainer, {
      openChatByDefault: true,
      exposeServiceManagerForTesting: true,
      messaging: { skipWelcome: true, customSendMessage: async () => {} },
      ...props,
      // Wrap the store before the view mounts, so every listener the view
      // adds is counted.
      onBeforeRender: (value: ChatInstance) => {
        if (instance) {
          return;
        }
        instance = value;
        const store = chatStore(value.serviceManager);
        const { subscribe, dispatch } = store;
        store.subscribe = (listener) =>
          subscribe(() => {
            listeners.calls += 1;
            listener();
          });
        store.dispatch = (action) => {
          listeners.dispatches += 1;
          return dispatch(action);
        };
      },
      onAfterRender: () => {
        rendered = true;
      },
    } as any);
  const element = (props: Partial<PublicConfig>) =>
    strict
      ? React.createElement(React.StrictMode, null, chatElement(props))
      : chatElement(props);
  await act(async () => {
    root.render(element(config));
  });
  const deadline = performance.now() + 20_000;
  while (!(instance && rendered)) {
    if (performance.now() > deadline) {
      throw new Error('chat did not render');
    }
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
  return {
    instance: instance as unknown as ChatInstance,
    listeners,
    rerender: (props: Partial<PublicConfig>) =>
      act(async () => {
        root.render(element({ ...config, ...props }));
      }),
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

function textOf(message: MessageResponse | undefined) {
  return (message?.output?.generic?.[0] as { text?: string })?.text ?? '';
}

function writerFor(instance: ChatInstance, kind: Kind) {
  if (kind === 'addMessageChunk') {
    return (text: string) =>
      instance.messaging.addMessageChunk({
        streaming_metadata: { response_id: 'live' },
        partial_item: {
          response_type: MessageResponseTypes.TEXT,
          text,
          streaming_metadata: { id: 'text' },
        },
      } as any);
  }
  return (text: string) =>
    instance.messaging.upsertMessage(
      'live',
      MessageState.STREAMING,
      (previous) => ({
        id: 'live',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.TEXT,
              text: textOf(previous as MessageResponse) + text,
              streaming_metadata: { id: 'text' },
            } as any,
          ],
        },
      })
    );
}

/** Per write, after `size` earlier messages: rows rendered, and listener calls per dispatch. */
async function measure(kind: Kind, size: number, options?: MountOptions) {
  const chat = await mount({}, options);
  try {
    await act(async () => {
      await chat.instance.messaging.insertHistory(historyOf(size));
    });
    const write = writerFor(chat.instance, kind);
    // The first write adds the streamed row; the ones after change it.
    await act(async () => {
      await write('seed');
    });
    const rows: number[] = [];
    const listenerCalls: number[] = [];
    for (let index = 0; index < WRITES; index++) {
      commits.rows = 0;
      chat.listeners.calls = 0;
      chat.listeners.dispatches = 0;
      commits.counting = true;
      await act(async () => {
        await write('x');
      });
      commits.counting = false;
      rows.push(commits.rows);
      listenerCalls.push(chat.listeners.calls / chat.listeners.dispatches);
    }
    const { messages } = chat.instance.state.get() as any;
    expect(textOf(messages[size])).toBe(`seed${'x'.repeat(WRITES)}`);
    return { rows, listenerCalls };
  } finally {
    commits.counting = false;
    await chat.unmount();
  }
}

describe('message list render churn', () => {
  it('can count rows through the commit hook', async () => {
    const result = await measure('addMessageChunk', 1);
    // Without the hook installed, nothing counts and every write reads 0.
    expect(result.rows.every((count) => count > 0)).toBe(true);
  }, 60_000);

  it.each(KINDS)(
    'renders only the streamed row (%s)',
    async (kind) => {
      const small = await measure(kind, 10);
      const large = await measure(kind, 1000);
      expect({ 10: small.rows, 1000: large.rows }).toEqual({
        10: Array(WRITES).fill(1),
        1000: Array(WRITES).fill(1),
      });
    },
    120_000
  );

  // StrictMode detaches and attaches every ref again on mount. A row must keep
  // its ref callback through that, or every later write renders it.
  it('renders only the streamed row in StrictMode', async () => {
    const result = await measure('addMessageChunk', 10, { strict: true });
    expect(result.rows).toEqual(Array(WRITES).fill(1));
  }, 60_000);

  it.each(KINDS)(
    "the row connector doesn't subscribe (%s)",
    async (kind) => {
      const small = await measure(kind, 10);
      const large = await measure(kind, 1000);
      // Listener calls each drawn row adds to one dispatch. A text row's
      // subtree still subscribes through its markdown and type components;
      // the row connector adds none.
      const perRow = large.listenerCalls.map(
        (calls, index) => (calls - small.listenerCalls[index]) / 990
      );
      expect(perRow).toEqual(Array(WRITES).fill(ROW_SUBTREE_LISTENERS));
    },
    120_000
  );

  it('an earlier row draws a changed string and theme', async () => {
    const chat = await mount();
    try {
      await act(async () => {
        await chat.instance.messaging.insertHistory(historyOf(3));
      });
      await act(async () => {
        await writerFor(chat.instance, 'addMessageChunk')('seed');
      });
      const firstRow = () =>
        getChatShadowRoot()?.querySelectorAll<HTMLElement>(
          '.cds-aichat--message--focus-handle'
        )[0];
      const firstRowAvatar = () =>
        firstRow()
          ?.closest('.cds-aichat--message')
          ?.querySelector('.cds--watsonx-avatar');
      expect(firstRowAvatar()).toBeTruthy();

      await chat.rerender({
        strings: { messages_focusHandle: 'Changed focus handle' },
        aiEnabled: false,
      });

      expect(firstRow()?.getAttribute('aria-label')).toBe(
        'Changed focus handle'
      );
      expect(firstRowAvatar()).toBeFalsy();
    } finally {
      await chat.unmount();
    }
  }, 60_000);
});

/**
 * The store subscriptions a text row's subtree holds, outside the row
 * connector. One of them is the response footer's language-pack read.
 */
const ROW_SUBTREE_LISTENERS = 7;
