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
import { waitFor } from '@testing-library/react';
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
import { allByRole } from './helpers/contract/dom';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const WRITES = 5;
const KINDS = ['addMessageChunk', 'upsertMessage'] as const;
type Kind = (typeof KINDS)[number];

/**
 * `count` earlier messages: assistant text replies, each after one of the
 * user's own messages unless `withRequests` is false.
 */
function historyOf(count: number, withRequests = true): HistoryItem[] {
  return Array.from({ length: count }, (_, index) => ({
    message:
      withRequests && index % 2 === 0
        ? {
            id: `request-${index}`,
            input: { message_type: 'text', text: `q${index}` },
          }
        : {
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

/**
 * Listener calls the app store makes, the reads of its state those listeners
 * make, and the dispatches that made them. A listener reads the state before
 * it runs its selector, so these reads count the selector runs a dispatch
 * sets off. Reads outside a listener, such as a timer's, aren't counted.
 */
interface ListenerCount {
  calls: number;
  reads: number;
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
  const listeners: ListenerCount = { calls: 0, reads: 0, dispatches: 0 };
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
        const { subscribe, dispatch, getState } = store;
        let inListener = 0;
        store.getState = () => {
          if (inListener) {
            listeners.reads += 1;
          }
          return getState();
        };
        store.subscribe = (listener) =>
          subscribe(() => {
            listeners.calls += 1;
            inListener += 1;
            try {
              listener();
            } finally {
              inListener -= 1;
            }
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

/**
 * Per write, after `size` earlier messages: rows rendered, and store listener
 * calls and their state reads per dispatch.
 */
let measured = 0;

async function measure(kind: Kind, size: number, options?: MountOptions) {
  // A namespace per run, so a run never picks up the chat the last one left.
  measured += 1;
  const chat = await mount({ namespace: `churn-${measured}` }, options);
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
    const reads: number[] = [];
    for (let index = 0; index < WRITES; index++) {
      commits.rows = 0;
      chat.listeners.calls = 0;
      chat.listeners.reads = 0;
      chat.listeners.dispatches = 0;
      commits.counting = true;
      await act(async () => {
        await write('x');
      });
      commits.counting = false;
      rows.push(commits.rows);
      listenerCalls.push(chat.listeners.calls / chat.listeners.dispatches);
      reads.push(chat.listeners.reads / chat.listeners.dispatches);
    }
    const { messages } = chat.instance.state.get() as any;
    expect(textOf(messages[size])).toBe(`seed${'x'.repeat(WRITES)}`);
    return { rows, listenerCalls, reads };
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
    'runs the same store listeners at 10 and 1,000 messages (%s)',
    async (kind) => {
      const small = await measure(kind, 10);
      const large = await measure(kind, 1000);
      // Per dispatch. Each component in a row that reads the store shares
      // one subscription with the same component in every other row.
      expect({
        listeners: large.listenerCalls,
        reads: large.reads,
      }).toEqual({ listeners: small.listenerCalls, reads: small.reads });
    },
    120_000
  );

  it('an earlier row draws a changed string and theme', async () => {
    const chat = await mount();
    try {
      await act(async () => {
        await chat.instance.messaging.insertHistory(historyOf(3, false));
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
  /**
   * Mounts with `config`, draws `text` as an earlier assistant reply, then
   * streams a later one, so the earlier row is one a write doesn't change.
   */
  async function earlierRow(text: string, config: Partial<PublicConfig>) {
    const chat = await mount(config);
    await act(async () => {
      await chat.instance.messaging.insertHistory([
        {
          message: {
            id: 'earlier',
            output: {
              generic: [{ response_type: MessageResponseTypes.TEXT, text }],
            },
          },
          time: new Date(Date.UTC(2026, 0, 1)).toISOString(),
        },
        ...historyOf(4).map((item, index) => ({
          ...item,
          time: new Date(Date.UTC(2026, 0, 2, 0, 0, index)).toISOString(),
        })),
      ] as HistoryItem[]);
    });
    await act(async () => {
      await writerFor(chat.instance, 'addMessageChunk')('seed');
    });
    return chat;
  }

  /** Each element under `root`, through shadow roots, that matches `selector`. */
  function deepAll(root: ParentNode, selector: string): Element[] {
    return Array.from(root.querySelectorAll('*')).flatMap((element) => [
      ...(element.matches(selector) ? [element] : []),
      ...(element.shadowRoot ? deepAll(element.shadowRoot, selector) : []),
    ]);
  }

  it('an earlier row follows a language-pack change', async () => {
    const chat = await earlierRow('```text\nalpha\n```', {
      strings: { codeSnippet_tooltipContent: 'Copy before' },
    });
    try {
      await waitFor(() =>
        expect(allByRole('button', 'Copy before')).toHaveLength(1)
      );
      await chat.rerender({
        strings: { codeSnippet_tooltipContent: 'Copy after' },
      });
      await waitFor(() =>
        expect(allByRole('button', 'Copy after')).toHaveLength(1)
      );
    } finally {
      await chat.unmount();
    }
  }, 60_000);

  it('an earlier row follows a shouldSanitizeHTML change', async () => {
    const chat = await earlierRow(
      '<span data-probe="1" onclick="void 0">probe</span>',
      { shouldSanitizeHTML: false }
    );
    const probe = () => deepAll(document.body, '[data-probe]')[0];
    try {
      await waitFor(() => expect(probe()?.hasAttribute('onclick')).toBe(true));
      await chat.rerender({ shouldSanitizeHTML: true });
      await waitFor(() => expect(probe()?.hasAttribute('onclick')).toBe(false));
      expect(probe()).toBeTruthy();
    } finally {
      await chat.unmount();
    }
  }, 60_000);

  it('an earlier row follows a markdown config change', async () => {
    const chat = await earlierRow('[Docs](#source)', {});
    const docsLink = () => allByRole('link', 'Docs')[0];
    try {
      await waitFor(() =>
        expect(docsLink()?.getAttribute('href')).toBe('#source')
      );
      await chat.rerender({
        markdown: {
          customRenderers: { link: () => ({ href: '#after' }) },
        },
      } as Partial<PublicConfig>);
      await waitFor(() =>
        expect(docsLink()?.getAttribute('href')).toBe('#after')
      );
    } finally {
      await chat.unmount();
    }
  }, 60_000);
});
