/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { EventBus } from '../../../src/sdk/events/EventBus';
import { ExtensionHosts } from '../../../src/chat/services/extensionHosts';
import type { ChatInstance } from '../../../src/types/instance/ChatInstance';
import { BusEventType } from '../../../src/types/events/eventBusTypes';
import { registerInlineTarget } from '../../../src/chat/components/portals/inputNodeHosts';
import { inputNodeIdentity } from '../../../src/chat/utils/inputNodeSlots';
import { LIGHT_DOM_PORTAL_EVENT } from '@carbon/ai-chat-components/es/components/aichat-prompt-line/tiptap/render-in-light-dom.js';
import { slotSourceOf } from '../../test_helpers';
import { html, nothing, render as renderLit } from 'lit';

const noMessages = {
  getState: () => ({ allMessagesByID: {} }),
  subscribe: () => () => {},
};

function setup(isRequestFooterEnabled: () => boolean = () => true) {
  const eventBus = new EventBus();
  const instance = eventBus as unknown as ChatInstance;
  const chatWrapper = document.createElement('div');
  document.body.append(chatWrapper);
  const hosts = new ExtensionHosts(
    slotSourceOf(instance),
    chatWrapper,
    noMessages,
    isRequestFooterEnabled
  );
  hosts.connect();
  const fire = (event: unknown) => eventBus.fireSync(event as never, instance);
  return { eventBus, instance, chatWrapper, hosts, fire };
}

const restartEvent = { type: BusEventType.RESTART_CONVERSATION };

function response(slot: string) {
  return {
    type: BusEventType.USER_DEFINED_RESPONSE,
    data: { slot, fullMessage: { id: slot }, message: { id: slot } },
  };
}

function footer(slotName: string) {
  return {
    type: BusEventType.CUSTOM_FOOTER_SLOT,
    data: { slotName, message: {}, messageItem: {} },
  };
}

afterEach(() => {
  document.body.innerHTML = '';
});

const restart = restartEvent;

describe('extension host records', () => {
  it('tracks user-defined responses and their chunks', () => {
    const { hosts, fire } = setup();
    const records = () => hosts.getSnapshot().userDefinedResponse as any;

    fire({
      type: BusEventType.USER_DEFINED_RESPONSE,
      data: { slot: 's1', fullMessage: { id: 'm1' }, message: { id: 'i1' } },
    });
    expect(records().s1.fullMessage).toEqual({ id: 'm1' });
    expect(records().s1.messageItem).toEqual({ id: 'i1' });

    fire({
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      data: { slot: 's1', chunk: { partial_item: { t: 'p1' } } },
    });
    expect(records().s1.partialItems).toEqual([{ t: 'p1' }]);

    fire({
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      data: { slot: 's1', chunk: { complete_item: { id: 'i2' } } },
    });
    expect(records().s1.messageItem).toEqual({ id: 'i2' });

    fire(restart);
    expect(records()).toEqual({});
  });

  it('ignores user-defined response and chunk events with no slot', () => {
    const { hosts, fire } = setup();
    const before = hosts.getSnapshot().userDefinedResponse;

    fire({
      type: BusEventType.USER_DEFINED_RESPONSE,
      data: { fullMessage: { id: 'm1' }, message: { id: 'i1' } },
    });
    fire({
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      data: { chunk: { partial_item: { t: 'p1' } } },
    });
    fire({
      type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
      data: { chunk: { complete_item: { id: 'i2' } } },
    });

    expect(hosts.getSnapshot().userDefinedResponse).toBe(before);
    expect(hosts.getSnapshot().userDefinedResponse).toEqual({});
  });

  it('tracks custom message footers', () => {
    const { hosts, fire } = setup();
    const records = () => hosts.getSnapshot().customFooter as any;

    fire({
      type: BusEventType.CUSTOM_FOOTER_SLOT,
      data: {
        slotName: 'footer1',
        message: { id: 'msg1' },
        messageItem: { id: 'item1', text: 'Hello' },
        additionalData: { customKey: 'customValue', count: 42 },
      },
    });

    expect(records().footer1.slotName).toBe('footer1');
    expect(records().footer1.message).toEqual({ id: 'msg1' });
    expect(records().footer1.messageItem).toEqual({
      id: 'item1',
      text: 'Hello',
    });
    expect(records().footer1.additionalData).toEqual({
      customKey: 'customValue',
      count: 42,
    });
    expect(Object.keys(records())).toEqual(['footer1']);

    fire(restart);
    expect(records()).toEqual({});
  });

  it('accumulates one request footer per slot and clears them on restart', () => {
    const { hosts, fire } = setup();
    const records = () => hosts.getSnapshot().customRequestFooter as any;

    fire({
      type: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT,
      data: {
        slotName: 'request-footer-1',
        message: { id: 'm1', input: { text: 'first' } },
      },
    });
    fire({
      type: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT,
      data: {
        slotName: 'request-footer-2',
        message: { id: 'm2', input: { text: 'second' } },
      },
    });

    expect(Object.keys(records())).toEqual([
      'request-footer-1',
      'request-footer-2',
    ]);
    expect(records()['request-footer-1'].message.input.text).toBe('first');
    expect(records()['request-footer-2'].message.input.text).toBe('second');

    fire(restart);
    expect(records()).toEqual({});
  });

  it('accumulates no request footers until the host has a render callback', () => {
    // The prop the host has not passed yet. The service asks on every event,
    // so it can arrive after the chat has booted.
    const host: { renderCustomRequestFooter?: () => null } = {};
    const { hosts, fire } = setup(() =>
      Boolean(host.renderCustomRequestFooter)
    );
    const records = () => hosts.getSnapshot().customRequestFooter;

    fire({
      type: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT,
      data: {
        slotName: 'request-footer-1',
        message: { id: 'm1', input: { text: 'before' } },
      },
    });
    expect(records()).toEqual({});

    host.renderCustomRequestFooter = () => null;
    fire({
      type: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT,
      data: {
        slotName: 'request-footer-2',
        message: { id: 'm2', input: { text: 'after' } },
      },
    });
    expect(Object.keys(records())).toEqual(['request-footer-2']);
  });

  it('keeps each kind the same object until that kind changes', () => {
    const { hosts, fire } = setup();
    const before = hosts.getSnapshot();

    fire({
      type: BusEventType.CUSTOM_FOOTER_SLOT,
      data: { slotName: 'f1', message: {}, messageItem: {} },
    });

    const after = hosts.getSnapshot();
    expect(after.customFooter).not.toBe(before.customFooter);
    expect(after.userDefinedResponse).toBe(before.userDefinedResponse);
    expect(after.customRequestFooter).toBe(before.customRequestFooter);
  });
});

describe.each([
  {
    name: 'user-defined responses',
    events: [
      {
        type: BusEventType.USER_DEFINED_RESPONSE,
        data: { slot: 's1', fullMessage: { id: 'm1' }, message: { id: 'i1' } },
      },
      {
        type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
        data: { slot: 's1', chunk: { partial_item: { text: 'partial' } } },
      },
      {
        type: BusEventType.CHUNK_USER_DEFINED_RESPONSE,
        data: { slot: 's1', chunk: { complete_item: { id: 'i1' } } },
      },
    ],
  },
  {
    name: 'custom message footers',
    events: [
      {
        type: BusEventType.CUSTOM_FOOTER_SLOT,
        data: {
          slotName: 'footer1',
          message: { id: 'm1' },
          messageItem: { id: 'i1' },
        },
      },
    ],
  },
  {
    name: 'custom request footers',
    events: [
      {
        type: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT,
        data: { slotName: 'request-footer-1', message: { id: 'm1' } },
      },
    ],
  },
])('disconnecting from $name', ({ events }) => {
  it('stops record updates and preserves other subscribers to the same events', () => {
    const { eventBus, hosts, fire, instance } = setup();
    const onChange = jest.fn();
    hosts.subscribe(onChange);
    const unrelatedListener = jest.fn();
    const eventTypes = new Set([
      ...events.map(({ type }) => type),
      restart.type,
    ]);
    eventBus.on(
      Array.from(eventTypes, (type) => ({ type, handler: unrelatedListener }))
    );

    for (const event of [...events, restart]) {
      onChange.mockClear();
      fire(event);
      expect(onChange).toHaveBeenCalledTimes(1);
    }

    hosts.disconnect();
    hosts.disconnect();
    onChange.mockClear();
    unrelatedListener.mockClear();

    for (const event of [...events, restart]) {
      fire(event);
      expect(onChange).not.toHaveBeenCalled();
      expect(unrelatedListener).toHaveBeenLastCalledWith(event, instance);
    }
    expect(unrelatedListener).toHaveBeenCalledTimes(events.length + 1);
  });
});

describe('extension slot hosts', () => {
  function attached(chatWrapper: HTMLElement) {
    return Array.from(chatWrapper.children);
  }

  it('keeps one detached host per slot until it should attach', () => {
    const { hosts, chatWrapper, fire } = setup();
    fire(response('r1'));

    const host = hosts.hostFor('userDefinedResponse', 'r1');
    expect(hosts.hostFor('userDefinedResponse', 'r1')).toBe(host);
    expect(host.getAttribute('slot')).toBe('r1');
    expect(host.isConnected).toBe(false);

    hosts.setHasContent('userDefinedResponse', 'r1', true);
    expect(host.isConnected).toBe(false);

    hosts.setRendererPresent('userDefinedResponse', true);
    expect(attached(chatWrapper)).toEqual([host]);
  });

  it('detaches a host without content and reattaches the same element', () => {
    const { hosts, chatWrapper, fire } = setup();
    fire(response('r1'));
    hosts.setRendererPresent('userDefinedResponse', true);
    const host = hosts.hostFor('userDefinedResponse', 'r1');
    hosts.setHasContent('userDefinedResponse', 'r1', true);

    hosts.setHasContent('userDefinedResponse', 'r1', false);
    expect(host.isConnected).toBe(false);
    hosts.setHasContent('userDefinedResponse', 'r1', true);
    expect(attached(chatWrapper)).toEqual([host]);
  });

  it('attaches hosts again after disconnect without duplicating them', () => {
    const { hosts, chatWrapper, fire } = setup();
    fire(response('r1'));
    hosts.setRendererPresent('userDefinedResponse', true);
    const host = hosts.hostFor('userDefinedResponse', 'r1');
    hosts.setHasContent('userDefinedResponse', 'r1', true);

    hosts.connect();
    expect(attached(chatWrapper)).toEqual([host]);
    hosts.disconnect();
    hosts.disconnect();
    expect(attached(chatWrapper)).toEqual([]);
    hosts.connect();
    expect(attached(chatWrapper)).toEqual([host]);
  });

  it('releases only the removed renderer kind and nodes it created', () => {
    const { hosts, chatWrapper, fire } = setup();
    const callerNode = document.createElement('p');
    chatWrapper.append(callerNode);
    fire(response('r1'));
    fire(footer('f1'));
    hosts.setRendererPresent('userDefinedResponse', true);
    hosts.setRendererPresent('customFooter', true);
    const responseHost = hosts.hostFor('userDefinedResponse', 'r1');
    const footerHost = hosts.hostFor('customFooter', 'f1');
    hosts.setHasContent('userDefinedResponse', 'r1', true);
    hosts.setHasContent('customFooter', 'f1', true);

    hosts.setRendererPresent('customFooter', false);

    // The chat places its hosts ahead of the page's own children.
    expect(attached(chatWrapper)).toEqual([responseHost, callerNode]);
    expect(footerHost.isConnected).toBe(false);
  });

  it('releases every kind on restart and creates fresh hosts after it', () => {
    const { hosts, chatWrapper, fire } = setup();
    fire(response('r1'));
    fire(footer('f1'));
    hosts.setRendererPresent('userDefinedResponse', true);
    hosts.setRendererPresent('customFooter', true);
    const responseHost = hosts.hostFor('userDefinedResponse', 'r1');
    hosts.setHasContent('userDefinedResponse', 'r1', true);
    hosts.hostFor('customFooter', 'f1');
    hosts.setHasContent('customFooter', 'f1', true);

    fire(restartEvent);

    expect(attached(chatWrapper)).toEqual([]);
    fire(response('r1'));
    expect(hosts.hostFor('userDefinedResponse', 'r1')).not.toBe(responseHost);
  });

  it('shows records collected while disconnected, but no request footers', () => {
    const { hosts, fire } = setup();
    hosts.disconnect();
    fire(response('while-away'));
    fire({
      type: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT,
      data: { slotName: 'away-footer', message: { id: 'm', input: {} } },
    });
    const listener = jest.fn();
    hosts.subscribe(listener);

    hosts.connect();
    expect(Object.keys(hosts.getSnapshot().userDefinedResponse)).toEqual([
      'while-away',
    ]);
    expect(listener).toHaveBeenCalledTimes(1);
    // No view gate was registered while disconnected.
    expect(hosts.getSnapshot().customRequestFooter).toEqual({});
  });

  it('releases hosts on reconnect when a restart emptied their records meanwhile', () => {
    const { hosts, chatWrapper, fire } = setup();
    fire(response('r1'));
    hosts.setRendererPresent('userDefinedResponse', true);
    const host = hosts.hostFor('userDefinedResponse', 'r1');
    hosts.setHasContent('userDefinedResponse', 'r1', true);
    hosts.disconnect();
    fire(restartEvent);

    hosts.connect();
    expect(hosts.getSnapshot().userDefinedResponse).toEqual({});
    expect(attached(chatWrapper)).toEqual([]);
    fire(response('r1'));
    expect(hosts.hostFor('userDefinedResponse', 'r1')).not.toBe(host);
  });

  it('leaves a host that was moved out of the chat element', () => {
    const { hosts, fire } = setup();
    fire(response('r1'));
    hosts.setRendererPresent('userDefinedResponse', true);
    const host = hosts.hostFor('userDefinedResponse', 'r1');
    hosts.setHasContent('userDefinedResponse', 'r1', true);
    const elsewhere = document.createElement('section');
    document.body.append(elsewhere);
    elsewhere.append(host);

    hosts.disconnect();

    expect(host.parentNode).toBe(elsewhere);
  });

  it('collects request footers for a renderer reported after boot', () => {
    const { hosts, fire } = setup(() => false);
    const event = (slotName: string) => ({
      type: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT,
      data: { slotName, message: { id: slotName } },
    });

    fire(event('before'));
    hosts.setRendererPresent('customRequestFooter', true);
    fire(event('after'));

    expect(Object.keys(hosts.getSnapshot().customRequestFooter)).toEqual([
      'after',
    ]);
  });
});

describe('editor light-DOM hosts', () => {
  function setupEditor() {
    const result = setup();
    const shadowRoot = result.chatWrapper.attachShadow({ mode: 'open' });
    const editor = document.createElement('div');
    shadowRoot.append(editor);
    const place = (htmlElement?: HTMLElement) => {
      const container = document.createElement('span');
      editor.append(container);
      result.chatWrapper.dispatchEvent(
        new CustomEvent(LIGHT_DOM_PORTAL_EVENT, {
          detail: { container, hostTag: 'span', htmlElement },
        })
      );
      return container;
    };
    const lightHosts = () =>
      Array.from(result.chatWrapper.children).filter((node) =>
        node.getAttribute('slot')?.startsWith('cds-aichat-light-dom-')
      );
    return { ...result, editor, place, lightHosts };
  }

  it('keeps one host per node and removes it when the node leaves the editor', async () => {
    const { hosts, place, lightHosts } = setupEditor();
    const chip = document.createElement('b');

    const container = place(chip);

    expect(lightHosts()).toHaveLength(1);
    expect(lightHosts()[0].firstChild).toBe(chip);
    const slot = container.querySelector('slot');
    expect(slot.getAttribute('name')).toBe(
      lightHosts()[0].getAttribute('slot')
    );
    expect(hosts.getSnapshot().lightDom).toHaveLength(1);

    container.remove();
    await Promise.resolve();

    expect(lightHosts()).toHaveLength(0);
    expect(hosts.getSnapshot().lightDom).toHaveLength(0);
  });

  it('keeps editor entries through a restart', () => {
    const { hosts, place, fire } = setupEditor();
    place(document.createElement('b'));
    fire(response('r1'));

    fire(restartEvent);

    expect(hosts.getSnapshot().lightDom).toHaveLength(1);
  });

  it('releases its listener and observer on disconnect', async () => {
    const { hosts, place, lightHosts } = setupEditor();
    const container = place(document.createElement('b'));
    const observerDisconnect = jest.spyOn(
      MutationObserver.prototype,
      'disconnect'
    );

    hosts.disconnect();

    expect(observerDisconnect).toHaveBeenCalled();
    expect(lightHosts()).toHaveLength(0);
    place(document.createElement('i'));
    expect(lightHosts()).toHaveLength(0);
    expect(hosts.getSnapshot().lightDom).toHaveLength(1);

    // A node deleted while disconnected is pruned on reconnect.
    container.remove();
    hosts.connect();
    expect(lightHosts()).toHaveLength(0);
    expect(hosts.getSnapshot().lightDom).toHaveLength(0);
    observerDisconnect.mockRestore();
  });

  it('restores the host of a live node on reconnect', () => {
    const { hosts, place, lightHosts } = setupEditor();
    place(document.createElement('b'));
    const [host] = lightHosts();

    hosts.disconnect();
    hosts.connect();

    expect(lightHosts()).toEqual([host]);
  });

  it('restores hosts on reconnect where clearing a page Lit part keeps them', () => {
    const { chatWrapper, hosts, place, lightHosts } = setupEditor();
    // The part runs to the end of the wrapper's children, so clearing it
    // removes every node after its marker.
    renderLit(html`${html`<p>Banner</p>`}`, chatWrapper);
    place(document.createElement('b'));
    place(document.createElement('i'));
    const placed = lightHosts();

    hosts.disconnect();
    hosts.connect();
    renderLit(nothing, chatWrapper);

    expect(chatWrapper.textContent).not.toContain('Banner');
    expect(lightHosts()).toEqual(placed);
  });
});

it('stops following the store after disconnect', () => {
  const listeners = new Set<() => void>();
  const store = {
    getState: () => ({ allMessagesByID: {} }),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const hosts = new ExtensionHosts(
    slotSourceOf(new EventBus()),
    document.createElement('div'),
    store,
    () => false
  );

  hosts.connect();
  expect(listeners.size).toBe(1);
  hosts.disconnect();
  expect(listeners.size).toBe(0);
});

describe('input-node hosts', () => {
  function messageWith(node: { type: string }) {
    return {
      id: 'm',
      input: {
        text: 'x',
        display_content: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [node] }],
        },
      },
    };
  }

  function setupMessages() {
    const listeners = new Set<() => void>();
    let allMessagesByID: Record<string, unknown> = {
      m: messageWith({ type: 'taskCard' }),
    };
    const store = {
      getState: () => ({ allMessagesByID }) as never,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const eventBus = new EventBus();
    const instance = eventBus as unknown as ChatInstance;
    const chatWrapper = document.createElement('div');
    document.body.append(chatWrapper);
    const hosts = new ExtensionHosts(
      slotSourceOf(instance),
      chatWrapper,
      store,
      () => false
    );
    hosts.connect();
    const setMessages = (next: Record<string, unknown>) => {
      allMessagesByID = next;
      listeners.forEach((listener) => listener());
    };
    const fire = (event: unknown) =>
      eventBus.fireSync(event as never, instance);
    return { hosts, chatWrapper, setMessages, fire };
  }

  it('marks an inline host placed only once its target registers, and keeps it placed', () => {
    const { hosts, chatWrapper } = setupMessages();
    const onChange = jest.fn();
    hosts.subscribe(onChange);
    const [entry] = hosts.getSnapshot().inputNode;
    expect(entry.isInline).toBe(true);
    const host = hosts.inputNodeHostFor(entry);
    hosts.setRendererPresent('inputNode', true);
    hosts.setHasContent('inputNode', entry.slotKey, true);
    expect(hosts.isInputNodePlaced(entry.slotKey)).toBe(false);

    const target = document.createElement('span');
    const fallback = document.createElement('span');
    target.append(fallback);
    chatWrapper.append(target);
    const unregister = registerInlineTarget(
      chatWrapper,
      entry.slotKey,
      target,
      fallback
    );

    expect(host.parentElement).toBe(target);
    // The inline reset styles skip this class.
    expect(host.className).toBe('cds-aichat-markdown-inline-plugin');
    expect(hosts.isInputNodePlaced(entry.slotKey)).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);

    unregister();
    registerInlineTarget(chatWrapper, entry.slotKey, target, fallback);
    expect(hosts.isInputNodePlaced(entry.slotKey)).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('replaces a host whose node changes between token and other kinds', () => {
    const { hosts, setMessages } = setupMessages();
    const [entry] = hosts.getSnapshot().inputNode;
    const first = hosts.inputNodeHostFor(entry);
    expect(hosts.inputNodeHostFor(entry)).toBe(first);

    setMessages({ m: messageWith({ type: 'mention' }) });

    const [next] = hosts.getSnapshot().inputNode;
    expect(next.slotKey).toBe(entry.slotKey);
    expect(hosts.inputNodeHostFor(next)).not.toBe(first);
  });

  function blockMessage(id: string) {
    return {
      id,
      input: {
        text: 'x',
        display_content: { type: 'doc', content: [{ type: 'taskCard' }] },
      },
    };
  }

  /** Reports a renderer and content for each entry, as the adapter does. */
  function attachAll(hosts: ExtensionHosts) {
    hosts.setRendererPresent('inputNode', true);
    return hosts.getSnapshot().inputNode.map((entry) => {
      const host = hosts.inputNodeHostFor(entry);
      hosts.setHasContent('inputNode', entry.slotKey, true);
      return host;
    });
  }

  it('keeps the other host attached when one of two messages leaves', () => {
    const { hosts, setMessages } = setupMessages();
    const kept = blockMessage('b');
    setMessages({ a: blockMessage('a'), b: kept });
    const [removedHost, keptHost] = attachAll(hosts);
    const chatWrapper = keptHost.parentElement;
    expect(chatWrapper).not.toBeNull();
    expect(removedHost.parentElement).toBe(chatWrapper);

    setMessages({ b: kept });

    const [entry] = hosts.getSnapshot().inputNode;
    expect(entry.slotKey).toBe('b::0');
    expect(removedHost.parentElement).toBeNull();
    expect(keptHost.parentElement).toBe(chatWrapper);
    expect(hosts.inputNodeHostFor(entry)).toBe(keptHost);
  });

  it('detaches input-node hosts on disconnect and reattaches them on reconnect', () => {
    const { hosts, setMessages } = setupMessages();
    setMessages({ a: blockMessage('a') });
    const [host] = attachAll(hosts);
    const chatWrapper = host.parentElement;
    expect(chatWrapper).not.toBeNull();

    hosts.disconnect();
    expect(host.parentElement).toBeNull();

    hosts.connect();
    expect(host.parentElement).toBe(chatWrapper);
    expect(chatWrapper.children).toHaveLength(1);
  });

  it('keeps a slot identity across message updates until its node changes', () => {
    const { hosts, setMessages } = setupMessages();
    const sent = blockMessage('a');
    setMessages({ a: sent });
    const [first] = hosts.getSnapshot().inputNode;

    // An equal copy, as a status update writes: a new message and node object.
    setMessages({ a: JSON.parse(JSON.stringify(sent)) });
    const [copied] = hosts.getSnapshot().inputNode;
    expect(copied.state).not.toBe(first.state);
    expect(copied.state.message).not.toBe(first.state.message);
    expect(inputNodeIdentity(copied.state)).toBe(
      inputNodeIdentity(first.state)
    );

    const edited = JSON.parse(JSON.stringify(sent));
    edited.input.display_content.content[0].attrs = { label: 'edited' };
    setMessages({ a: edited });
    const [changed] = hosts.getSnapshot().inputNode;
    expect(inputNodeIdentity(changed.state)).not.toBe(
      inputNodeIdentity(first.state)
    );
  });

  it('gives two slots that share one node object their own identity', () => {
    const { hosts, setMessages } = setupMessages();
    const node = { type: 'taskCard' };
    setMessages({
      a: {
        id: 'a',
        input: {
          text: 'x',
          display_content: { type: 'doc', content: [node, node] },
        },
      },
    });
    const [left, right] = hosts.getSnapshot().inputNode;
    expect(left.state.node).toBe(right.state.node);
    expect(inputNodeIdentity(left.state)).not.toBe(
      inputNodeIdentity(right.state)
    );
  });

  it('keeps input-node hosts through a restart and releases them with their message', () => {
    const { hosts, setMessages, fire } = setupMessages();
    const [entry] = hosts.getSnapshot().inputNode;
    const host = hosts.inputNodeHostFor(entry);

    fire(restartEvent);
    expect(hosts.getSnapshot().inputNode).toEqual([entry]);
    expect(hosts.inputNodeHostFor(entry)).toBe(host);

    setMessages({});
    expect(hosts.getSnapshot().inputNode).toEqual([]);
    expect(hosts.inputNodeHostFor(entry)).not.toBe(host);
  });
});
