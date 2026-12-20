/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * React render props stay live through the shared container. Their hosts land
 * in `cds-aichat-container`'s light DOM, where page CSS reaches them, and the
 * app's own slots project them from the same shadow root. Removing a render
 * prop removes its hosts, so a slot with nothing to show has no host and its
 * fallback content shows.
 */

import React, {
  StrictMode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import type NativeChatHeader from '@carbon/ai-chat-components/es/components/aichat-shell/aichat-chat-header.js';
import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';
import { LIGHT_DOM_PORTAL_EVENT } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/tiptap/render-in-light-dom.js';

import '../../../src/web-components/cds-aichat-container';
import { ChatContainer } from '../../../src/react/ChatContainer';
import { ChatCustomElement } from '../../../src/react/ChatCustomElement';
import type CdsAiChatContainerElement from '../../../src/web-components/cds-aichat-container/cds-aichat-container';
import { ChatContainerProps } from '../../../src/types/component/ChatContainer';
import { ChatInstance } from '../../../src/types/instance/ChatInstance';
import {
  MessageInputType,
  MessageRequest,
  MessageResponseTypes,
} from '../../../src/types/messaging/Messages';
import {
  addUserDefinedResponse,
  createBaseConfig,
  getChatHost,
  getChatShadowRoot,
  setupAfterEach,
  setupBeforeEach,
} from '../../test_helpers';

const config = { ...createBaseConfig(), openChatByDefault: true };

class TestErrorBoundary extends React.Component<
  { children: React.ReactNode; onError: (error: Error) => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error);
  }

  render() {
    return this.state.failed ? (
      <span data-probe="host-error-boundary" />
    ) : (
      this.props.children
    );
  }
}

/**
 * The app slot a host node is projected into, or null when nothing picked it
 * up. A host in the container's light DOM is assigned straight to the slot the
 * app renders, with no forwarding in between.
 */
function assignedSlotFor(slot: string) {
  return (hostFor(slot) as HTMLElement | null)?.assignedSlot ?? null;
}

function hostFor(slot: string) {
  return getChatHost().querySelector(`:scope > [slot="${slot}"]`);
}

function hostsFor(slot: string) {
  return getChatHost().querySelectorAll(`:scope > [slot="${slot}"]`);
}

function inputTarget(owner: HTMLElement, key: string) {
  return owner.querySelector(
    `[data-aichat-input-node-slot="${key}"]`
  ) as HTMLElement;
}

function inputHost(owner: HTMLElement, key: string) {
  const target = inputTarget(owner, key);
  return target?.children.length > 1
    ? (target.lastElementChild as HTMLElement)
    : null;
}

function inputFallback(owner: HTMLElement, key: string) {
  return inputTarget(owner, key)?.firstElementChild as HTMLElement;
}

/**
 * Boots a React chat and returns its instance plus a props updater. With
 * `strict`, the chat renders under `StrictMode`, which replays effects.
 */
async function boot(props: Partial<ChatContainerProps> = {}, strict = false) {
  let instance: ChatInstance | null = null;
  const onBeforeRender = (chat: ChatInstance) => {
    instance = chat;
  };
  const Wrapper = strict ? StrictMode : React.Fragment;
  const view = render(
    <Wrapper>
      <ChatContainer {...config} {...props} onBeforeRender={onBeforeRender} />
    </Wrapper>
  );
  await waitFor(() => expect(instance).not.toBeNull(), { timeout: 5000 });
  await waitFor(() =>
    expect(
      deepQuerySelector(getChatShadowRoot(), '[data-testid="input_field"]')
    ).not.toBeNull()
  );
  return {
    instance,
    unmount: () => view.unmount(),
    update: (next: Partial<ChatContainerProps>) =>
      view.rerender(
        <Wrapper>
          <ChatContainer
            {...config}
            {...next}
            onBeforeRender={onBeforeRender}
          />
        </Wrapper>
      ),
  };
}

/** Drains the microtask queue and a short timer, enough for Lit updates. */
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 50));
}

/**
 * Boots a plain cds-aichat-container and returns its instance plus a
 * property-setter update function, mirroring `boot()` above.
 */
async function bootWC(props: Partial<Record<string, unknown>> = {}): Promise<{
  element: CdsAiChatContainerElement;
  instance: ChatInstance;
  update: (next: Record<string, unknown>) => Promise<void>;
}> {
  const element = document.createElement(
    'cds-aichat-container'
  ) as CdsAiChatContainerElement;
  let instance: ChatInstance | null = null;
  Object.assign(element, {
    config,
    ...props,
    onBeforeRender: (chat: ChatInstance) => {
      instance = chat;
    },
  });
  document.body.appendChild(element);
  await waitFor(() => expect(instance).not.toBeNull(), { timeout: 5000 });
  await waitFor(() =>
    expect(
      element.shadowRoot?.querySelector('.cds-aichat--react-app')
    ).not.toBeNull()
  );
  return {
    element,
    instance: instance as ChatInstance,
    update: async (next: Record<string, unknown>) => {
      Object.assign(element, next);
      await element.updateComplete;
    },
  };
}

/** A stateful child, so a remount shows as a reset count. */
function Counter({ id }: { id: string }) {
  const [count, setCount] = useState(0);
  return (
    <button
      type="button"
      data-probe={id}
      onClick={() => setCount((value) => value + 1)}>
      {count}
    </button>
  );
}

function probe(id: string) {
  return document.querySelector<HTMLElement>(`[data-probe="${id}"]`);
}

function addFooterMessage(instance: ChatInstance, slotName: string) {
  return act(() =>
    instance.messaging.addMessage({
      id: `with-${slotName}`,
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.TEXT,
            text: 'reply',
            message_item_options: {
              custom_footer_slot: { slot_name: slotName, is_on: true },
            },
          },
        ],
      },
    } as never)
  );
}

function sendTaskCard(instance: ChatInstance, id: string) {
  return sendRequest(instance, {
    id,
    input: {
      message_type: MessageInputType.TEXT,
      text: 'Ship it',
      display_content: {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'taskCard', attrs: { label: 'Ship it' } }],
          },
        ],
      },
    },
  });
}

/**
 * Places content in the page's light DOM the way the editor does for a token
 * or node view: a container in the chat's shadow root asks for a host.
 */
function placeInLightDom(htmlElement: HTMLElement) {
  const container = document.createElement('span');
  getChatShadowRoot().appendChild(container);
  getChatHost().dispatchEvent(
    new CustomEvent(LIGHT_DOM_PORTAL_EVENT, {
      detail: { container, hostTag: 'span', htmlElement },
    })
  );
  return container;
}

function sendRequest(instance: ChatInstance, request: Partial<MessageRequest>) {
  return act(() =>
    instance.send({
      input: { message_type: MessageInputType.TEXT, text: 'hello' },
      ...request,
    } as MessageRequest)
  );
}

describe('React render props through the shared container', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  it('adds, streams into, replaces, and removes user-defined content after boot', async () => {
    const { instance, update } = await boot();

    await addUserDefinedResponse(instance, 'udr-late', { label: 'first' });
    await act(() =>
      instance.messaging.addMessageChunk({
        streaming_metadata: { response_id: 'udr-stream' },
        partial_item: {
          streaming_metadata: { id: 'item-1' },
          response_type: MessageResponseTypes.USER_DEFINED,
          user_defined: { label: 'chunk' },
        },
      } as never)
    );

    const renderA = jest.fn((state) => (
      <p data-probe="a">
        {state.messageItem?.user_defined?.label ??
          `partials:${state.partialItems?.length ?? 0}`}
      </p>
    ));
    update({ renderUserDefinedResponse: renderA });

    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll('[data-probe="a"]')).map(
          (node) => node.textContent
        )
      ).toEqual(expect.arrayContaining(['first', 'partials:1']))
    );
    const streamingHost = Array.from(
      document.querySelectorAll('[data-probe="a"]')
    ).find((node) => node.textContent === 'partials:1').parentElement;
    await act(() =>
      instance.messaging.addMessageChunk({
        streaming_metadata: { response_id: 'udr-stream' },
        complete_item: {
          streaming_metadata: { id: 'item-1' },
          response_type: MessageResponseTypes.USER_DEFINED,
          user_defined: { label: 'complete' },
        },
      } as never)
    );
    await waitFor(() => expect(streamingHost.textContent).toBe('complete'));
    expect(hostFor(streamingHost.getAttribute('slot'))).toBe(streamingHost);

    const firstHost = document.querySelector('[data-probe="a"]').parentElement;
    const slot = firstHost.getAttribute('slot');
    expect(firstHost.parentElement).toBe(getChatHost());
    await waitFor(() => expect(assignedSlotFor(slot)).not.toBeNull());

    update({
      renderUserDefinedResponse: () => <p data-probe="b">replaced</p>,
    });
    await waitFor(() =>
      expect(document.querySelector('[data-probe="b"]')).not.toBeNull()
    );
    expect(hostFor(slot)).toBe(firstHost);

    update({ renderUserDefinedResponse: () => null });
    await waitFor(() => expect(firstHost).toBeEmptyDOMElement());
    expect(hostFor(slot)).toBe(firstHost);

    update({});
    await waitFor(() => expect(hostFor(slot)).toBeNull());
  });

  it('keeps hosts attached through StrictMode and does not duplicate them when a renderer is re-added', async () => {
    const { instance, update } = await boot({}, true);
    await addUserDefinedResponse(instance, 'udr-strict', { label: 'strict' });

    const renderResponse = (state: {
      messageItem?: { user_defined?: { label?: string } };
    }) => <p data-probe="strict">{state.messageItem?.user_defined?.label}</p>;
    update({ renderUserDefinedResponse: renderResponse });

    await waitFor(() =>
      expect(document.querySelector('[data-probe="strict"]')?.textContent).toBe(
        'strict'
      )
    );
    const host = document.querySelector('[data-probe="strict"]').parentElement;
    const slot = host.getAttribute('slot');
    expect(host.parentElement).toBe(getChatHost());
    expect(hostsFor(slot)).toHaveLength(1);

    update({});
    await waitFor(() => expect(hostsFor(slot)).toHaveLength(0));

    update({ renderUserDefinedResponse: renderResponse });
    await waitFor(() => expect(hostFor(slot)?.textContent).toBe('strict'));
    expect(hostsFor(slot)).toHaveLength(1);
  });

  it('updates request footers while collecting only messages sent with a renderer', async () => {
    const { instance, update } = await boot();
    await sendRequest(instance, { id: 'before' });

    update({
      renderCustomRequestFooter: (slotName, message) => (
        <span data-probe="footer">{message.id}</span>
      ),
    });
    await sendRequest(instance, { id: 'after' });

    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll('[data-probe="footer"]')).map(
          (node) => node.textContent
        )
      ).toEqual(['after'])
    );
    const host = document.querySelector('[data-probe="footer"]').parentElement;
    const slotName = host.getAttribute('slot');
    await waitFor(() => expect(assignedSlotFor(slotName)).not.toBeNull());

    update({
      renderCustomRequestFooter: (_slotName, message) => (
        <span data-probe="footer">Updated {message.id}</span>
      ),
    });
    await waitFor(() => expect(host.textContent).toBe('Updated after'));
    expect(hostFor(slotName)).toBe(host);

    update({});
    await waitFor(() => expect(hostFor(slotName)).toBeNull());
    await sendRequest(instance, { id: 'disabled' });

    update({
      renderCustomRequestFooter: (_slotName, message) => (
        <span data-probe="footer">{message.id}</span>
      ),
    });
    await sendRequest(instance, { id: 'reenabled' });
    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll('[data-probe="footer"]')).map(
          (node) => node.textContent
        )
      ).toEqual(['after', 'reenabled'])
    );
  });

  it('renders request footers for history inserted before the chat renders', async () => {
    let instance: ChatInstance | null = null;
    render(
      <ChatContainer
        {...config}
        onBeforeRender={async (chat) => {
          instance = chat;
          await chat.messaging.insertHistory([
            {
              time: '2026-01-01T00:00:00.000Z',
              message: {
                id: 'restored',
                input: { message_type: MessageInputType.TEXT, text: 'earlier' },
              },
            } as never,
          ]);
        }}
        renderCustomRequestFooter={(_slotName, message) => (
          <span data-probe="restored-footer">{message.id}</span>
        )}
      />
    );
    await waitFor(() => expect(instance).not.toBeNull(), { timeout: 5000 });
    await waitFor(() =>
      expect(probe('restored-footer')?.textContent).toBe('restored')
    );
  });

  it('adds and removes user-defined content via cds-aichat-container callback', async () => {
    const { instance, update } = await bootWC();

    await addUserDefinedResponse(instance, 'wc-udr', { label: 'hello' });
    await settle();

    expect(document.querySelectorAll('[slot^="wc-udr"]')).toHaveLength(0);

    const cache = new Map<string, HTMLElement>();
    await update({
      renderUserDefinedResponse: (state: {
        messageItem?: { user_defined?: { label?: string } };
      }) => {
        const el =
          cache.get(String(state.messageItem?.user_defined?.label)) ??
          document.createElement('p');
        el.setAttribute('data-probe', 'wc-udr');
        el.textContent = state.messageItem?.user_defined?.label ?? '';
        cache.set(el.textContent, el);
        return el;
      },
    });
    await waitFor(() =>
      expect(document.querySelector('[data-probe="wc-udr"]')).not.toBeNull()
    );

    // Identity is stable across an unrelated update.
    const before = document.querySelector('[data-probe="wc-udr"]');
    await update({ assistantName: 'Updated' });
    await settle();
    expect(document.querySelector('[data-probe="wc-udr"]')).toBe(before);

    // Removing the callback removes the host.
    await update({ renderUserDefinedResponse: undefined });
    await settle();
    expect(document.querySelector('[data-probe="wc-udr"]')).toBeNull();
  });

  it('removes the slot host when a cds-aichat-container callback returns null', async () => {
    const { element, instance, update } = await bootWC({
      renderUserDefinedResponse: () => {
        const content = document.createElement('span');
        content.dataset.probe = 'wc-null';
        return content;
      },
    });
    await addUserDefinedResponse(instance, 'wc-null', {});
    const content = await waitFor(() => {
      const match = element.querySelector<HTMLElement>(
        '[data-probe="wc-null"]'
      );
      expect(match).not.toBeNull();
      return match as HTMLElement;
    });
    const host = content.parentElement;
    const slotName = host?.getAttribute('slot');
    expect(slotName).toMatch(/^slot-user-defined-/);

    await update({
      renderUserDefinedResponse: (): HTMLElement | null => null,
    });
    await waitFor(() => expect(host?.isConnected).toBe(false));
    expect(element.querySelector(`[slot="${slotName}"]`)).toBeNull();

    // A later result reattaches the same host.
    await update({ renderUserDefinedResponse: () => content });
    await waitFor(() =>
      expect(element.querySelector(`[slot="${slotName}"]`)).toBe(host)
    );
    expect(host.firstChild).toBe(content);
  });

  it('adds, replaces, and removes a message footer renderer after boot', async () => {
    const renderUserDefinedResponse = () => <p data-probe="kept-response" />;
    const { instance, update } = await boot({ renderUserDefinedResponse });
    await addUserDefinedResponse(instance, 'kept-response');
    await addFooterMessage(instance, 'footer-1');
    expect(hostFor('footer-1')).toBeNull();
    const responseHost = (
      await waitFor(() => {
        const node = probe('kept-response');
        expect(node).not.toBeNull();
        return node;
      })
    ).parentElement;
    const callerNode = document.createElement('div');
    callerNode.setAttribute('slot', 'caller-owned');
    getChatHost().appendChild(callerNode);
    const writeable = Object.values(instance.writeableElements)[0];
    expect(writeable.parentNode).toBe(getChatHost());

    update({
      renderUserDefinedResponse,
      renderCustomMessageFooter: (slotName) => (
        <span data-probe="message-footer">{slotName}</span>
      ),
    });

    await waitFor(() =>
      expect(
        document.querySelector('[data-probe="message-footer"]')?.textContent
      ).toBe('footer-1')
    );
    await waitFor(() => expect(assignedSlotFor('footer-1')).not.toBeNull());
    const host = hostFor('footer-1');

    update({
      renderUserDefinedResponse,
      renderCustomMessageFooter: (slotName) => (
        <span data-probe="message-footer">Updated {slotName}</span>
      ),
    });
    await waitFor(() => expect(host.textContent).toBe('Updated footer-1'));
    expect(hostFor('footer-1')).toBe(host);

    // Removing the footer renderer releases only the footer hosts.
    update({ renderUserDefinedResponse });
    await waitFor(() => expect(hostFor('footer-1')).toBeNull());
    expect(responseHost.parentElement).toBe(getChatHost());
    expect(callerNode.parentElement).toBe(getChatHost());
    expect(writeable.parentNode).toBe(getChatHost());
  });

  it('restores the inline fallback when an input-node renderer returns null or is removed', async () => {
    const { instance, update } = await boot();
    await sendRequest(instance, {
      id: 'rich',
      input: {
        message_type: MessageInputType.TEXT,
        text: 'Ship it',
        display_content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'taskCard', attrs: { label: 'Ship it' } }],
            },
          ],
        },
      },
    });

    const slotName = 'rich::0.0';
    const bubbleSlot = () =>
      deepQuerySelector(
        getChatShadowRoot(),
        `slot[name="rich::paragraph.0"]`
      ) as HTMLSlotElement;
    await waitFor(() => expect(bubbleSlot()).not.toBeNull());
    expect(bubbleSlot().assignedNodes()).toHaveLength(1);
    expect(inputFallback(getChatHost(), slotName).textContent).toBe('Ship it');
    expect(inputFallback(getChatHost(), slotName).hidden).toBe(false);

    update({ renderUserDefinedInputNode: () => <b>custom</b> });
    await waitFor(() =>
      expect(assignedSlotFor('rich::paragraph.0')).not.toBeNull()
    );
    expect(inputHost(getChatHost(), slotName).textContent).toBe('custom');
    expect(inputHost(getChatHost(), slotName).getRootNode()).toBe(document);
    expect(inputFallback(getChatHost(), slotName).hidden).toBe(true);

    const host = inputHost(getChatHost(), slotName);
    expect(host.tagName).toBe('SPAN');
    update({ renderUserDefinedInputNode: () => <b>Updated custom</b> });
    await waitFor(() => expect(host.textContent).toBe('Updated custom'));
    expect(inputHost(getChatHost(), slotName)).toBe(host);

    update({ renderUserDefinedInputNode: () => null });
    await waitFor(() => expect(inputHost(getChatHost(), slotName)).toBeNull());
    expect(bubbleSlot().assignedNodes()).toHaveLength(1);
    expect(inputFallback(getChatHost(), slotName).textContent).toBe('Ship it');
    expect(inputFallback(getChatHost(), slotName).hidden).toBe(false);

    update({ renderUserDefinedInputNode: () => <b>Restored custom</b> });
    await waitFor(() =>
      expect(inputHost(getChatHost(), slotName)?.textContent).toBe(
        'Restored custom'
      )
    );
    expect(assignedSlotFor('rich::paragraph.0')).not.toBeNull();

    update({});
    await waitFor(() => expect(inputHost(getChatHost(), slotName)).toBeNull());
    expect(bubbleSlot().assignedNodes()).toHaveLength(1);
    expect(inputFallback(getChatHost(), slotName).textContent).toBe('Ship it');
    expect(inputFallback(getChatHost(), slotName).hidden).toBe(false);
  });

  it('projects custom renderUserDefinedInputNode content for a mention and keeps the default command chip', async () => {
    const { instance, update } = await boot();
    await sendRequest(instance, {
      id: 'token-rich',
      input: {
        message_type: MessageInputType.TEXT,
        text: '@Alice /deploy',
        display_content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'mention', attrs: { id: 'u1', label: 'Alice' } },
                { type: 'text', text: ' ' },
                { type: 'command', attrs: { id: 'c1', label: 'deploy' } },
              ],
            },
          ],
        },
      },
    });

    const mentionSlot = 'token-rich::0.0';
    const commandSlot = 'token-rich::0.2';
    await waitFor(() =>
      expect(inputTarget(getChatHost(), mentionSlot)).not.toBeNull()
    );
    await waitFor(() =>
      expect(inputTarget(getChatHost(), commandSlot)).not.toBeNull()
    );
    const defaultChip = (name: string, type: string) =>
      inputFallback(getChatHost(), name).querySelector(
        `[data-token-type="${type}"]`
      );
    await waitFor(() =>
      expect(defaultChip(mentionSlot, 'mention')?.textContent).toBe('Alice')
    );
    expect(defaultChip(commandSlot, 'command')?.textContent).toBe('deploy');

    update({
      renderUserDefinedInputNode: ({ node }) =>
        node.type === 'mention' ? (
          <b data-probe="mention-chip">@{String(node.attrs?.label ?? '')}</b>
        ) : null,
    });

    await waitFor(() =>
      expect(inputHost(getChatHost(), mentionSlot)?.textContent).toBe('@Alice')
    );
    expect(inputHost(getChatHost(), mentionSlot)?.tagName).toBe('SPAN');
    expect(inputHost(getChatHost(), mentionSlot)?.getRootNode()).toBe(document);
    expect(inputFallback(getChatHost(), mentionSlot).hidden).toBe(true);
    expect(inputHost(getChatHost(), commandSlot)).toBeNull();
    expect(inputFallback(getChatHost(), commandSlot).hidden).toBe(false);
  });

  it('keeps the default chip when renderUserDefinedInputNode returns false for a mention', async () => {
    const { instance, update } = await boot();
    await sendRequest(instance, {
      id: 'token-false',
      input: {
        message_type: MessageInputType.TEXT,
        text: '@Alice',
        display_content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'mention', attrs: { id: 'u1', label: 'Alice' } },
              ],
            },
          ],
        },
      },
    });

    const mentionSlot = 'token-false::0.0';
    update({
      renderUserDefinedInputNode: () => false as unknown as React.ReactNode,
    });

    await waitFor(() =>
      expect(inputTarget(getChatHost(), mentionSlot)).not.toBeNull()
    );
    expect(inputHost(getChatHost(), mentionSlot)).toBeNull();
    await waitFor(() =>
      expect(
        inputFallback(getChatHost(), mentionSlot).querySelector(
          '[data-token-type="mention"]'
        )?.textContent
      ).toBe('Alice')
    );
  });

  it('keeps the default chip when a cds-aichat-container callback returns null', async () => {
    const renderUserDefinedInputNode: CdsAiChatContainerElement['renderUserDefinedInputNode'] =
      ({ node }) => {
        if (node.type !== 'mention') {
          return null;
        }
        const chip = document.createElement('b');
        chip.textContent = `@${node.attrs?.label}`;
        return chip;
      };
    const { element, instance } = await bootWC({ renderUserDefinedInputNode });
    await sendRequest(instance, {
      id: 'wc-token',
      input: {
        message_type: MessageInputType.TEXT,
        text: '@Alice /deploy',
        display_content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'mention', attrs: { id: 'u1', label: 'Alice' } },
                { type: 'text', text: ' ' },
                { type: 'command', attrs: { id: 'c1', label: 'deploy' } },
              ],
            },
          ],
        },
      },
    });

    await waitFor(() =>
      expect(inputHost(element, 'wc-token::0.0')?.textContent).toBe('@Alice')
    );
    expect(inputHost(element, 'wc-token::0.0')?.getRootNode()).toBe(document);
    expect(inputHost(element, 'wc-token::0.2')).toBeNull();
    expect(inputFallback(element, 'wc-token::0.2').hidden).toBe(false);
    expect(
      inputFallback(element, 'wc-token::0.2').querySelector(
        '[data-token-type="command"]'
      )?.textContent
    ).toBe('deploy');
  });

  it('keeps a cds-aichat-container callback element across later messages', async () => {
    const renderUserDefinedInputNode = jest.fn(() =>
      document.createElement('b')
    );
    const { element, instance } = await bootWC({ renderUserDefinedInputNode });
    await sendRequest(instance, {
      id: 'wc-kept',
      input: {
        message_type: MessageInputType.TEXT,
        text: 'Ship it',
        display_content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'taskCard', attrs: { label: 'Ship it' } }],
            },
          ],
        },
      },
    });

    const mounted = () =>
      inputHost(element, 'wc-kept::0.0')?.querySelector('b');
    await waitFor(() => expect(mounted()).not.toBeNull());
    const first = mounted();
    const calls = renderUserDefinedInputNode.mock.calls.length;

    await addUserDefinedResponse(instance, 'wc-later');
    expect(mounted()).toBe(first);
    expect(renderUserDefinedInputNode).toHaveBeenCalledTimes(calls);
  });

  it('renders a chip in each slot when one node object appears twice', async () => {
    const renderUserDefinedInputNode = () => {
      const chip = document.createElement('b');
      chip.textContent = 'chip';
      return chip;
    };
    const { element, instance } = await bootWC({ renderUserDefinedInputNode });
    const alice = { type: 'mention', attrs: { id: 'u1', label: 'Alice' } };
    await sendRequest(instance, {
      id: 'wc-alias',
      input: {
        message_type: MessageInputType.TEXT,
        text: '@Alice and @Alice',
        display_content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [alice, { type: 'text', text: ' and ' }, alice],
            },
          ],
        },
      },
    });

    const hostIn = (slot: string) => inputHost(element, slot);
    await waitFor(() =>
      expect(
        ['wc-alias::0.0', 'wc-alias::0.2'].map(
          (slot) => hostIn(slot)?.textContent
        )
      ).toEqual(['chip', 'chip'])
    );
  });

  it('renders input nodes through a cds-aichat-container callback', async () => {
    const { instance, update } = await bootWC();
    await update({
      renderUserDefinedInputNode: () => {
        const element = document.createElement('b');
        element.dataset.probe = 'wc-input-node';
        element.textContent = 'custom';
        return element;
      },
    });

    await sendRequest(instance, {
      id: 'wc-rich',
      input: {
        message_type: MessageInputType.TEXT,
        text: 'Ship it',
        display_content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'taskCard', attrs: { label: 'Ship it' } }],
            },
          ],
        },
      },
    });

    await waitFor(() =>
      expect(
        document.querySelector('[data-probe="wc-input-node"]')?.textContent
      ).toBe('custom')
    );
  });

  it.each([
    ['ChatContainer', ChatContainer],
    ['ChatCustomElement', ChatCustomElement],
  ] as const)(
    'keeps native home content and its assigned slot stable through %s',
    async (_name, Wrapper) => {
      let instance: ChatInstance;
      const after = jest.fn();
      const homescreen = { isOn: true, greeting: 'Welcome' };
      const host = (withPortal: boolean, greeting = 'Welcome') => (
        <Wrapper
          {...config}
          className=""
          homescreen={{ ...homescreen, greeting }}
          onBeforeRender={(chat) => {
            instance = chat;
          }}
          onAfterRender={after}
          renderWriteableElements={
            withPortal
              ? {
                  homeScreenAfterStartersElement: (
                    <Counter id="home-react-counter" />
                  ),
                }
              : undefined
          }
        />
      );
      const mounted = render(host(false));
      await waitFor(() => expect(after).toHaveBeenCalledTimes(1));
      const chat = getChatHost();
      const native = chat.shadowRoot.querySelector('cds-aichat-home-screen');
      expect(native).not.toBeNull();
      expect(native.shadowRoot).toBeNull();
      const writable =
        instance.writeableElements.homeScreenAfterStartersElement;
      const slot = native.querySelector<HTMLSlotElement>(
        'slot[name="homeScreenAfterStartersElement"]'
      );
      const body = () => native.querySelector('.cds-aichat--home-screen__body');
      expect(writable.parentNode).toBe(chat);
      expect(writable.assignedSlot).toBe(slot);
      expect(slot.getRootNode()).toBe(chat.shadowRoot);
      expect(
        body().classList.contains(
          'cds-aichat--home-screen__body--no-custom-content'
        )
      ).toBe(true);

      const imperative = document.createElement('button');
      imperative.textContent = '0';
      imperative.onclick = () => {
        imperative.textContent = String(Number(imperative.textContent) + 1);
      };
      writable.appendChild(imperative);
      // The home screen samples writable content when it renders, as on main, so a settled DOM write alone leaves
      // the class.
      await Promise.resolve();
      await (native as HTMLElement & { updateComplete: Promise<boolean> })
        .updateComplete;
      expect(
        body().classList.contains(
          'cds-aichat--home-screen__body--no-custom-content'
        )
      ).toBe(true);
      mounted.rerender(host(false, 'With content'));
      await waitFor(() =>
        expect(
          body().classList.contains(
            'cds-aichat--home-screen__body--custom-content'
          )
        ).toBe(true)
      );
      imperative.click();
      imperative.remove();
      mounted.rerender(host(false, 'Without content'));
      await waitFor(() =>
        expect(
          body().classList.contains(
            'cds-aichat--home-screen__body--no-custom-content'
          )
        ).toBe(true)
      );
      writable.appendChild(imperative);
      mounted.rerender(host(false, 'Content again'));
      await waitFor(() =>
        expect(
          body().classList.contains(
            'cds-aichat--home-screen__body--custom-content'
          )
        ).toBe(true)
      );
      expect(imperative.textContent).toBe('1');

      mounted.rerender(host(true));
      await waitFor(() => expect(probe('home-react-counter')).not.toBeNull());
      const counter = probe('home-react-counter');
      fireEvent.click(counter);
      expect(counter.textContent).toBe('1');
      mounted.rerender(host(true, 'Updated greeting'));
      await waitFor(() =>
        expect(native.querySelector('h2')?.textContent).toBe('Updated greeting')
      );
      expect(probe('home-react-counter')).toBe(counter);
      expect(counter.textContent).toBe('1');
      expect(imperative.parentNode).toBe(writable);
      expect(imperative.textContent).toBe('1');
      expect(instance.writeableElements.homeScreenAfterStartersElement).toBe(
        writable
      );
      expect(writable.assignedSlot).toBe(slot);
      expect(
        native.querySelector('slot[name="homeScreenAfterStartersElement"]')
      ).toBe(slot);
      expect(after).toHaveBeenCalledTimes(1);
    }
  );

  const HEADER_WRAPPERS = [
    ['ChatContainer', ChatContainer],
    ['ChatCustomElement', ChatCustomElement],
  ] as const;

  /**
   * Mounts `Wrapper` with a counter in the header's fixed actions, and returns
   * the native header's parts plus a `rerender` that can change the title or
   * swap in a custom header.
   */
  async function mountHeader(Wrapper: (typeof HEADER_WRAPPERS)[number][1]) {
    let instance: ChatInstance;
    const after = jest.fn();
    const host = (custom = false, title = 'Original header') => (
      <Wrapper
        {...config}
        className=""
        header={{ title }}
        onBeforeRender={(chat) => {
          instance = chat;
        }}
        onAfterRender={after}
        renderWriteableElements={{
          headerFixedActionsElement: <Counter id="native-header-counter" />,
          ...(custom
            ? {
                customHeader: (
                  <p data-probe="replacement-header">Custom header</p>
                ),
              }
            : {}),
        }}
      />
    );
    const mounted = render(host());
    await waitFor(() => expect(after).toHaveBeenCalledTimes(1));
    const chat = getChatHost();
    const native = chat.shadowRoot.querySelector('cds-aichat-header-view');
    const base = native.querySelector<HTMLElement & { headerTitle?: string }>(
      'cds-aichat-chat-header'
    );
    const content = instance.writeableElements.explainabilityPopoverContent;
    const fixed = instance.writeableElements.headerFixedActionsElement;
    const counter = probe('native-header-counter');
    fireEvent.click(counter);
    return {
      after,
      chat,
      native,
      base,
      content,
      fixed,
      counter,
      slot: content.assignedSlot,
      label: native.querySelector('cds-ai-label'),
      instance: () => instance,
      rerender: (custom?: boolean, title?: string) =>
        mounted.rerender(host(custom, title)),
    };
  }

  it.each(HEADER_WRAPPERS)(
    'renders the native header and its slots in the chat shadow root through %s',
    async (_name, Wrapper) => {
      const { chat, native, base, label, slot, fixed, counter } =
        await mountHeader(Wrapper);
      expect(native).not.toBeNull();
      expect(native.shadowRoot).toBeNull();
      expect(label.parentElement).toBe(base);
      expect(label.slot).toBe('decorator');
      expect(slot.getRootNode()).toBe(chat.shadowRoot);
      expect(slot.parentElement.slot).toBe('body-text');
      expect(slot.parentElement.parentElement).toBe(label);
      expect(fixed.assignedSlot.parentElement.slot).toBe('fixed-actions');
      expect(counter.textContent).toBe('1');
    }
  );

  it.each(HEADER_WRAPPERS)(
    'keeps the label, slots and consumer state through a %s title update',
    async (_name, Wrapper) => {
      const { native, base, label, content, slot, counter, rerender, after } =
        await mountHeader(Wrapper);
      const customExplanation = document.createElement('button');
      customExplanation.textContent = 'Host explanation';
      content.appendChild(customExplanation);
      await waitFor(() =>
        expect(
          native.querySelector('.cds-aichat--header__slug-label')
        ).toBeNull()
      );

      rerender(false, 'Updated header');

      await waitFor(() => expect(base.headerTitle).toBe('Updated header'));
      expect(native.querySelector('cds-ai-label')).toBe(label);
      expect(content.assignedSlot).toBe(slot);
      expect(customExplanation.parentNode).toBe(content);
      expect(probe('native-header-counter')).toBe(counter);
      expect(counter.textContent).toBe('1');
      expect(after).toHaveBeenCalledTimes(1);
    }
  );

  it.each(HEADER_WRAPPERS)(
    'keeps the header hosts and consumer state through a %s custom-header swap and back',
    async (_name, Wrapper) => {
      const { chat, content, fixed, counter, rerender, after, instance } =
        await mountHeader(Wrapper);
      const customExplanation = document.createElement('button');
      content.appendChild(customExplanation);

      rerender(true);

      await waitFor(() => expect(probe('replacement-header')).not.toBeNull());
      expect(content.parentNode).toBe(chat);
      expect(fixed.parentNode).toBe(chat);
      expect(customExplanation.parentNode).toBe(content);
      expect(probe('native-header-counter')).toBe(counter);
      expect(counter.textContent).toBe('1');

      rerender(false);

      await waitFor(() => expect(content.assignedSlot).not.toBeNull());
      expect(instance().writeableElements.explainabilityPopoverContent).toBe(
        content
      );
      expect(instance().writeableElements.headerFixedActionsElement).toBe(
        fixed
      );
      expect(customExplanation.parentNode).toBe(content);
      expect(probe('native-header-counter')).toBe(counter);
      expect(counter.textContent).toBe('1');
      expect(after).toHaveBeenCalledTimes(1);
    }
  );

  it('normalizes configured React icons while retaining Carbon descriptors through the native header adapter', async () => {
    const ReactIcon = React.forwardRef<SVGSVGElement>((_props, ref) => (
      <svg ref={ref} viewBox="0 0 16 16">
        <path d="M2 2h12v12H2z" />
      </svg>
    ));
    ReactIcon.displayName = 'HeaderTestIcon';
    const descriptor = {
      elem: 'svg',
      name: 'test-descriptor',
      size: 16,
      attrs: { viewBox: '0 0 16 16', width: 16, height: 16 },
      content: [{ elem: 'path', attrs: { d: 'M1 1h14v14H1z' } }],
    };
    const after = jest.fn();
    render(
      <ChatContainer
        {...config}
        onAfterRender={after}
        header={{
          actions: [
            {
              text: 'React icon',
              icon: ReactIcon,
              onClick: jest.fn(),
              fixed: true,
            },
            {
              text: 'Carbon icon',
              icon: descriptor,
              onClick: jest.fn(),
              fixed: true,
            },
          ],
        }}
      />
    );
    await waitFor(() => expect(after).toHaveBeenCalledTimes(1));
    const native = getChatHost().shadowRoot.querySelector(
      'cds-aichat-header-view'
    );
    const base = native.querySelector(
      'cds-aichat-chat-header'
    ) as NativeChatHeader;
    const reactAction = base.actions.find(
      (action) => action.text === 'React icon'
    );
    const carbonAction = base.actions.find(
      (action) => action.text === 'Carbon icon'
    );
    expect(reactAction.icon).toEqual(
      expect.objectContaining({
        elem: 'svg',
        content: expect.arrayContaining([
          expect.objectContaining({
            elem: 'path',
            attrs: expect.objectContaining({ d: 'M2 2h12v12H2z' }),
          }),
        ]),
      })
    );
    expect(carbonAction.icon).toEqual(descriptor);
    await waitFor(() =>
      expect(
        deepQuerySelector(base.shadowRoot, 'path[d="M2 2h12v12H2z"]')
      ).not.toBeNull()
    );
    expect(
      deepQuerySelector(base.shadowRoot, 'path[d="M1 1h14v14H1z"]')
    ).not.toBeNull();
  });

  it('updates writeable keys without replacing nodes or clearing imperative content', async () => {
    const { instance, update } = await boot();
    const nodes = Object.entries(instance.writeableElements);
    const footerNode = instance.writeableElements.footerElement;
    const afterInputNode = instance.writeableElements.afterInputElement;
    const imperative = document.createElement('span');
    imperative.textContent = 'Imperative footer';
    footerNode.appendChild(imperative);

    const expectNodesUnchanged = () => {
      for (const [name, node] of nodes) {
        expect(hostFor(name)).toBe(node);
      }
      expect(imperative.parentElement).toBe(footerNode);
      expect(imperative.textContent).toBe('Imperative footer');
    };
    const expectLayout = (footer: boolean, afterInput: boolean) => {
      expect(
        Boolean(
          deepQuerySelector(getChatShadowRoot(), '.cds-aichat--footer-element')
        )
      ).toBe(footer);
      expect(
        Boolean(
          deepQuerySelector(
            getChatShadowRoot(),
            '.cds-aichat--after-input-element'
          )
        )
      ).toBe(afterInput);
    };

    expect(footerNode.parentElement).toBe(getChatHost());
    expectLayout(true, true);
    expect(assignedSlotFor('footerElement')).not.toBeNull();
    expect(assignedSlotFor('afterInputElement')).not.toBeNull();

    update({ renderWriteableElements: {} });
    await waitFor(() => {
      expectLayout(false, false);
      expect(assignedSlotFor('footerElement')).toBeNull();
      expect(assignedSlotFor('afterInputElement')).toBeNull();
    });
    expectNodesUnchanged();

    update({
      renderWriteableElements: {
        footerElement: <p data-probe="writeable-footer">First footer</p>,
        afterInputElement: <p>After input</p>,
      },
    });
    await waitFor(() => {
      expect(assignedSlotFor('footerElement')).not.toBeNull();
      expect(assignedSlotFor('afterInputElement')).not.toBeNull();
      expect(footerNode.querySelector('p')?.textContent).toBe('First footer');
      expect(afterInputNode.textContent).toBe('After input');
    });
    expectNodesUnchanged();

    update({
      renderWriteableElements: {
        footerElement: <p data-probe="writeable-footer">Updated footer</p>,
      },
    });
    await waitFor(() => {
      expect(footerNode.querySelector('p')?.textContent).toBe('Updated footer');
      expect(assignedSlotFor('footerElement')).not.toBeNull();
      expect(assignedSlotFor('afterInputElement')).toBeNull();
      expect(afterInputNode.childNodes).toHaveLength(0);
      expectLayout(true, false);
    });
    expectNodesUnchanged();

    update({ renderWriteableElements: {} });
    await waitFor(() => {
      expect(assignedSlotFor('footerElement')).toBeNull();
      expect(footerNode.querySelector('p')).toBeNull();
    });
    expectNodesUnchanged();

    update({});
    await waitFor(() => {
      expect(assignedSlotFor('footerElement')).not.toBeNull();
      expect(assignedSlotFor('afterInputElement')).not.toBeNull();
    });
    expectNodesUnchanged();
  });
  describe('throwing slot callbacks', () => {
    it('logs a web-component callback error and keeps the chat mounted', async () => {
      const consoleError = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const boom = new Error('renderer boom');
      const { element, instance, update } = await bootWC({
        renderUserDefinedResponse: () => {
          const content = document.createElement('span');
          content.dataset.probe = 'wc-throw';
          return content;
        },
      });

      await addUserDefinedResponse(instance, 'throw-udr', {});
      const content = await waitFor(() => {
        const match = element.querySelector<HTMLElement>(
          '[data-probe="wc-throw"]'
        );
        expect(match).not.toBeNull();
        return match as HTMLElement;
      });
      const host = content.parentElement;

      await update({
        renderUserDefinedResponse: () => {
          throw boom;
        },
      });
      await waitFor(() =>
        expect(consoleError).toHaveBeenCalledWith(
          expect.stringContaining('Error in renderUserDefinedResponse:'),
          boom
        )
      );
      await waitFor(() => expect(host?.isConnected).toBe(false));
      expect(
        element.shadowRoot?.querySelector('[data-testid="input_field"]')
      ).not.toBeNull();
      consoleError.mockRestore();
    });

    it('lets a React render-prop error reach the host error boundary', async () => {
      const consoleError = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const boom = new Error('react renderer boom');
      const onError = jest.fn();
      let instance: ChatInstance | null = null;
      render(
        <TestErrorBoundary onError={onError}>
          <ChatContainer
            {...config}
            onBeforeRender={(chat) => {
              instance = chat;
            }}
            renderUserDefinedResponse={() => {
              throw boom;
            }}
          />
        </TestErrorBoundary>
      );
      await waitFor(() => expect(instance).not.toBeNull(), { timeout: 5000 });

      await addUserDefinedResponse(instance as ChatInstance, 'throw-react', {});
      await waitFor(() => expect(onError).toHaveBeenCalledWith(boom));
      expect(
        document.querySelector('[data-probe="host-error-boundary"]')
      ).not.toBeNull();
      consoleError.mockRestore();
    });
  });
});

describe('extension hosts outside React', () => {
  beforeEach(setupBeforeEach);
  afterEach(setupAfterEach);

  it('leaves one connected host per live extension under StrictMode', async () => {
    const renderers = {
      renderUserDefinedResponse: () => <p data-probe="strict-response" />,
      renderCustomMessageFooter: () => <p data-probe="strict-footer" />,
      renderCustomRequestFooter: () => <p data-probe="strict-request" />,
      renderUserDefinedInputNode: () => <b data-probe="strict-node" />,
    };
    const { instance } = await boot(renderers, true);
    await addUserDefinedResponse(instance, 'strict-all');
    await addFooterMessage(instance, 'strict-footer-slot');
    await sendTaskCard(instance, 'strict-rich');
    const editorNode = document.createElement('i');
    act(() => {
      placeInLightDom(editorNode);
    });

    const hostOf = async (id: string) =>
      waitFor(() => {
        const node = probe(id);
        expect(node).not.toBeNull();
        return node.parentElement;
      });
    const slotHosts = await Promise.all(
      ['strict-response', 'strict-footer', 'strict-request'].map(hostOf)
    );
    slotHosts.forEach((host) => {
      expect(host.parentElement).toBe(getChatHost());
      expect(hostsFor(host.getAttribute('slot'))).toHaveLength(1);
    });
    const nodeHost = await hostOf('strict-node');
    expect(nodeHost.isConnected).toBe(true);
    expect(
      document.querySelectorAll('[data-probe="strict-node"]')
    ).toHaveLength(1);
    const lightHost = editorNode.parentElement;
    expect(lightHost.parentElement).toBe(getChatHost());
    expect(hostsFor(lightHost.getAttribute('slot'))).toHaveLength(1);
  });

  it('renders React content from the editor into its page light-DOM host', async () => {
    await boot();
    const container = document.createElement('span');
    getChatShadowRoot().appendChild(container);

    act(() => {
      getChatHost().dispatchEvent(
        new CustomEvent(LIGHT_DOM_PORTAL_EVENT, {
          detail: {
            container,
            hostTag: 'span',
            reactNode: <b data-probe="light-react">chip</b>,
          },
        })
      );
    });

    await waitFor(() => expect(probe('light-react')).not.toBeNull());
    const host = probe('light-react').parentElement;
    expect(host.parentElement).toBe(getChatHost());
    expect(container.querySelector('slot').getAttribute('name')).toBe(
      host.getAttribute('slot')
    );

    // The editor dropped the node: its host and React content go too.
    act(() => container.remove());
    await waitFor(() => expect(probe('light-react')).toBeNull());
    expect(host.isConnected).toBe(false);
  });

  it('stops answering the editor once the chat unmounts', async () => {
    const { unmount } = await boot();
    const chat = getChatHost();
    unmount();
    await settle();

    const container = document.createElement('span');
    chat.shadowRoot.appendChild(container);
    chat.dispatchEvent(
      new CustomEvent(LIGHT_DOM_PORTAL_EVENT, {
        detail: {
          container,
          hostTag: 'span',
          htmlElement: document.createElement('b'),
        },
      })
    );

    expect(chat.querySelector('[slot^="cds-aichat-light-dom-"]')).toBeNull();
  });

  it('connects each host before its content runs layout effects', async () => {
    const seen: Record<string, boolean> = {};
    function Measured({ id }: { id: string }) {
      const ref = useRef<HTMLSpanElement>(null);
      useLayoutEffect(() => {
        seen[id] = ref.current.isConnected;
      }, [id]);
      return <span ref={ref} />;
    }
    const { instance } = await boot({
      renderUserDefinedResponse: () => <Measured id="response" />,
      renderCustomMessageFooter: () => <Measured id="footer" />,
      renderCustomRequestFooter: () => <Measured id="request" />,
      renderUserDefinedInputNode: () => <Measured id="node" />,
    });
    await addUserDefinedResponse(instance, 'measured');
    await addFooterMessage(instance, 'measured-footer');
    // A block node. The inline case is the next test.
    await sendRequest(instance, {
      id: 'measured-block',
      input: {
        message_type: MessageInputType.TEXT,
        text: 'Ship it',
        display_content: {
          type: 'doc',
          content: [{ type: 'taskCard', attrs: { label: 'Ship it' } }],
        },
      },
    });

    await waitFor(() =>
      expect(Object.keys(seen).sort()).toEqual([
        'footer',
        'node',
        'request',
        'response',
      ])
    );
    expect(seen).toEqual({
      response: true,
      footer: true,
      request: true,
      node: true,
    });
  });

  it('puts inline input-node content on the page before its mount effects run', async () => {
    const seen: Record<string, boolean> = {};
    function Inline() {
      const ref = useRef<HTMLElement>(null);
      useLayoutEffect(() => {
        const target = ref.current.closest('[data-aichat-input-node-slot]');
        seen.layout = ref.current.isConnected;
        seen.fallbackHidden =
          (target?.firstElementChild as HTMLElement)?.hidden === true;
      }, []);
      useEffect(() => {
        seen.passive = ref.current.isConnected;
      }, []);
      return <b ref={ref}>custom</b>;
    }
    const { instance } = await boot({
      renderUserDefinedInputNode: () => <Inline />,
    });

    await sendTaskCard(instance, 'inline-measured');

    await waitFor(() => expect(seen.passive).toBeDefined());
    expect(seen).toEqual({ layout: true, fallbackHidden: true, passive: true });
    const slotName = 'inline-measured::0.0';
    expect(inputHost(getChatHost(), slotName).textContent).toBe('custom');
  });

  it('keeps the inline fallback until content renders when the renderer arrives late', async () => {
    type InputNodeRenderer = ChatContainerProps['renderUserDefinedInputNode'];
    let setRenderer: (next: InputNodeRenderer) => void;
    let instance: ChatInstance | null = null;
    function LateRenderer() {
      const [renderer, setState] = useState<InputNodeRenderer>();
      setRenderer = (next) => setState(() => next);
      return (
        <ChatContainer
          {...config}
          onBeforeRender={(chat) => {
            instance = chat;
          }}
          renderUserDefinedInputNode={renderer}
        />
      );
    }
    render(<LateRenderer />);
    await waitFor(() => expect(instance).not.toBeNull(), { timeout: 5000 });
    await sendTaskCard(instance, 'late-inline');
    const slotName = 'late-inline::0.0';
    await waitFor(() =>
      expect(inputFallback(getChatHost(), slotName)).toBeTruthy()
    );
    const target = inputTarget(getChatHost(), slotName);
    const fallback = inputFallback(getChatHost(), slotName);
    const blank: boolean[] = [];
    const observer = new MutationObserver(() => {
      blank.push(fallback.hidden && !probe('late-inline'));
    });
    observer.observe(target, {
      attributes: true,
      childList: true,
      subtree: true,
    });

    // Outside act, as on a page: React runs passive effects in a later task.
    const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const wasActEnvironment = actEnvironment.IS_REACT_ACT_ENVIRONMENT;
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      setTimeout(() => setRenderer(() => <b data-probe="late-inline">late</b>));
      await waitFor(() => expect(probe('late-inline')).not.toBeNull());
    } finally {
      actEnvironment.IS_REACT_ACT_ENVIRONMENT = wasActEnvironment;
      observer.disconnect();
    }

    expect(fallback.hidden).toBe(true);
    expect(blank).not.toContain(true);
  });

  it('keeps hosts and React state across new render-prop identities and unrelated updates', async () => {
    const renderers = () => ({
      renderCustomMessageFooter: () => <Counter id="footer-count" />,
      renderCustomRequestFooter: (_slot: string, message: MessageRequest) =>
        message.id === 'counted' ? <Counter id="request-count" /> : null,
      renderUserDefinedInputNode: () => <Counter id="node-count" />,
    });
    const { instance, update } = await boot(renderers());
    await addFooterMessage(instance, 'counted-footer');
    await sendTaskCard(instance, 'counted');

    const ids = ['footer-count', 'request-count', 'node-count'];
    await waitFor(() => ids.forEach((id) => expect(probe(id)).not.toBeNull()));
    const buttons = ids.map(probe);
    const hosts = buttons.map((button) => button.parentElement);
    buttons.forEach((button) => fireEvent.click(button));
    buttons.forEach((button) => expect(button.textContent).toBe('1'));

    // New inline callbacks on every host render.
    update(renderers());
    await settle();
    // An unrelated config change and an unrelated message.
    update({ ...renderers(), assistantName: 'Unrelated' });
    await sendRequest(instance, { id: 'unrelated' });
    await settle();

    ids.forEach((id, index) => {
      expect(probe(id)).toBe(buttons[index]);
      expect(buttons[index].textContent).toBe('1');
      expect(buttons[index].parentElement).toBe(hosts[index]);
      expect(hosts[index].isConnected).toBe(true);
    });
  });
});
