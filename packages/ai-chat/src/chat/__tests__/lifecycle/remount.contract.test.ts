/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import type { Mock as VitestMock } from 'vitest';
import { act, waitFor } from '@testing-library/react';

import {
  BusEventType,
  ChatInstance,
  type LifecycleConfig,
  PublicConfig,
  ViewType,
} from '../../../aiChatEntry';
import {
  ContractElementTag,
  DANA,
  ELEMENT_TAGS,
  FakeBackend,
  WELCOME,
  addConnect,
  changeView,
  contractChat,
  contractCustomElementChat,
  contractElement,
  contractSetup,
  countChatReady,
  fakeBackend,
  fakeDesk,
  pause,
  removePastWindow,
  sendSources,
  showUnread,
  textResponse,
} from '../helpers/contract';

type HostName = 'ChatContainer' | ContractElementTag;

const HOSTS: HostName[] = ['ChatContainer', ...ELEMENT_TAGS];

/** One host's callbacks and backend, shared by every mount in a test. */
interface HostKit {
  backend: FakeBackend;
  onBeforeRender: VitestMock;
  onAfterRender: VitestMock;
  readyCount: () => number;
}

function hostKit(): HostKit {
  const ready = countChatReady();
  return {
    backend: fakeBackend({ autoResolve: true }),
    onBeforeRender: vi.fn(ready.onBeforeRender),
    onAfterRender: vi.fn(),
    readyCount: ready.count,
  };
}

/**
 * Mounts a chat through the named host with the kit's callbacks and backend,
 * and gives back its instance and a way to take it off the page.
 */
async function mountHost(
  host: HostName,
  kit: HostKit,
  lifecycle?: LifecycleConfig
): Promise<{ instance: ChatInstance; unmount: () => void }> {
  const config = {
    onBeforeRender: kit.onBeforeRender,
    onAfterRender: kit.onAfterRender,
    messaging: { customSendMessage: kit.backend.customSendMessage },
    lifecycle,
  };
  if (host === 'ChatContainer') {
    const { instance, unmount } = await contractChat(config);
    return { instance, unmount };
  }
  const { instance, remove } = await contractElement(host, {
    properties: config,
  });
  return { instance, unmount: remove };
}

/** Mounts, opens the main window, waits for chat:ready, and adds a reply. */
async function usedMount(
  host: HostName,
  kit: HostKit,
  lifecycle?: LifecycleConfig
) {
  const mount = await mountHost(host, kit, lifecycle);
  await changeView(mount.instance, ViewType.MAIN_WINDOW);
  await waitFor(() => expect(kit.readyCount()).toBe(1));
  await act(() =>
    mount.instance.messaging.addMessage(textResponse('Hi', 'r1'))
  );
  return mount;
}

/** A window that runs out as soon as the chat is removed. */
const PAST_WINDOW: LifecycleConfig = { releaseGraceMs: 0 };

// @covers event.chat:ready state.messages state.hasSentNonWelcomeMessage
// @covers config.messaging.customSendMessage config.lifecycle.releaseGraceMs
describe.each(HOSTS)('unmount and remount of %s', (host) => {
  contractSetup();

  it('runs both render callbacks, but not chat:ready again', async () => {
    const kit = hostKit();
    const first = await usedMount(host, kit);
    await act(async () => first.unmount());
    await mountHost(host, kit);
    expect(kit.onBeforeRender).toHaveBeenCalledTimes(2);
    expect(kit.onAfterRender).toHaveBeenCalledTimes(2);
    await pause();
    expect(kit.readyCount()).toBe(1);
  });

  it('keeps the messages and the saved flags', async () => {
    const kit = hostKit();
    const first = await usedMount(host, kit);
    await act(async () => first.unmount());
    const { instance } = await mountHost(host, kit);
    await pause();
    const state = instance.state.get();
    expect(state.hasSentNonWelcomeMessage).toBe(true);
    expect(state.messages.map(({ id }) => id)).toEqual(
      first.instance.state.get().messages.map(({ id }) => id)
    );
    expect(state.messages.map(({ id }) => id)).toContain('r1');
    // The chat already loaded, so it asks for no second welcome.
    expect(sendSources(kit.backend)).toEqual([WELCOME]);
  });

  it('hydrates a remount of a closed chat only when it opens', async () => {
    const kit = hostKit();
    const first = await mountHost(host, kit);
    await showUnread(first.instance);
    await act(async () => first.unmount());
    const { instance } = await mountHost(host, kit);
    await pause();
    expect(instance.getState().showUnreadIndicator).toBe(true);
    expect(kit.readyCount()).toBe(0);
    expect(sendSources(kit.backend)).toEqual([]);

    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(kit.readyCount()).toBe(1));
    expect(sendSources(kit.backend)).toEqual([WELCOME]);
  });
});

// @covers event.chat:ready state.messages state.hasSentNonWelcomeMessage
// @covers config.messaging.customSendMessage config.lifecycle.releaseGraceMs
describe.each(HOSTS)(
  'unmount and remount of %s after the grace window',
  (host) => {
    contractSetup();

    it('runs both render callbacks and fires chat:ready again', async () => {
      const kit = hostKit();
      const first = await usedMount(host, kit, PAST_WINDOW);
      await removePastWindow(first.unmount);
      await mountHost(host, kit, PAST_WINDOW);
      expect(kit.onBeforeRender).toHaveBeenCalledTimes(2);
      expect(kit.onAfterRender).toHaveBeenCalledTimes(2);
      await waitFor(() => expect(kit.readyCount()).toBe(2));
    });

    it('restores the saved flags, but not the messages', async () => {
      const kit = hostKit();
      const first = await usedMount(host, kit, PAST_WINDOW);
      expect(first.instance.getState().hasSentNonWelcomeMessage).toBe(true);
      await removePastWindow(first.unmount);
      const { instance } = await mountHost(host, kit, PAST_WINDOW);
      expect(instance.getState().hasSentNonWelcomeMessage).toBe(true);
      expect(instance.getState().messages.map(({ id }) => id)).not.toContain(
        'r1'
      );
      await waitFor(() => expect(kit.backend.requests).toHaveLength(2));
      await waitFor(() => expect(kit.readyCount()).toBe(2));
      const state = instance.getState();
      expect(state.hasSentNonWelcomeMessage).toBe(true);
      // The restored open window hydrates again, so its only message is a
      // new welcome request.
      expect(sendSources(kit.backend)).toEqual([WELCOME, WELCOME]);
      expect(state.messages.map(({ id }) => id)).toEqual([
        kit.backend.requests[1].request.id,
      ]);
    });

    it('hydrates a remount of a closed chat only when it opens', async () => {
      const kit = hostKit();
      const first = await mountHost(host, kit, PAST_WINDOW);
      await showUnread(first.instance);
      await removePastWindow(first.unmount);
      const { instance } = await mountHost(host, kit, PAST_WINDOW);
      await pause();
      expect(instance.getState().showUnreadIndicator).toBe(true);
      expect(kit.readyCount()).toBe(0);
      expect(sendSources(kit.backend)).toEqual([]);

      await changeView(instance, ViewType.MAIN_WINDOW);
      await waitFor(() => expect(kit.readyCount()).toBe(1));
      expect(sendSources(kit.backend)).toEqual([WELCOME]);
    });
  }
);

// @covers state.viewState event.chat:ready
describe.each(ELEMENT_TAGS)('unmount and remount of %s, view state', (tag) => {
  contractSetup();

  it('keeps the open main window', async () => {
    const kit = hostKit();
    const first = await usedMount(tag, kit);
    await act(async () => first.unmount());
    const { instance } = await mountHost(tag, kit);
    await waitFor(() =>
      expect(instance.getState().viewState).toEqual({
        launcher: false,
        mainWindow: true,
      })
    );
    await pause();
    expect(kit.readyCount()).toBe(1);
  });
});

// @covers event.chat:ready state.messages state.viewState
describe.each(ELEMENT_TAGS)('removing and adding back the same %s', (tag) => {
  contractSetup();

  it('keeps the chat: both render callbacks again, but not chat:ready, with the old messages', async () => {
    const kit = hostKit();
    const config = {
      onBeforeRender: kit.onBeforeRender,
      onAfterRender: kit.onAfterRender,
      messaging: { customSendMessage: kit.backend.customSendMessage },
    };
    const { instance, element } = await contractElement(tag, {
      properties: config,
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(kit.readyCount()).toBe(1));
    await act(() => instance.messaging.addMessage(textResponse('Hi', 'r1')));
    const before = instance.state.get().messages.map(({ id }) => id);

    // A removal that outlasts the task releases the chat.
    await act(async () => {
      element.remove();
    });
    await pause();
    await act(async () => {
      document.body.appendChild(element);
    });
    await waitFor(() => expect(kit.onAfterRender).toHaveBeenCalledTimes(2));
    expect(kit.onBeforeRender).toHaveBeenCalledTimes(2);
    const current: ChatInstance = kit.onBeforeRender.mock.calls[1][0];
    await waitFor(() =>
      expect(current.getState().viewState).toEqual({
        launcher: false,
        mainWindow: true,
      })
    );
    expect(current.getState().messages.map(({ id }) => id)).toEqual(before);
    expect(before).toContain('r1');
    expect(kit.readyCount()).toBe(1);
    expect(sendSources(kit.backend)).toEqual([WELCOME]);
  });
});

// @covers instance.state.subscribe instance.state.select state.messages
// Listeners stay with the chat through a remount.
describe('state listeners across removal and remount', () => {
  contractSetup();

  function removableChat(namespace: string) {
    return contractElement('cds-aichat-container', {
      properties: {
        namespace,
        openChatByDefault: true,
        messaging: { skipWelcome: true },
        lifecycle: { releaseGraceMs: 2000 },
      },
    });
  }

  it('keeps state listeners through a remount', async () => {
    const first = await removableChat('contract-state-remount');
    const subscriber = vi.fn();
    const selector = vi.fn();
    const stopSubscriber = first.instance.state.subscribe(subscriber);
    const stopSelector = first.instance.state.select(
      (state) => state.messages.length,
      selector
    );
    await act(async () => first.remove());
    await pause();

    const second = await removableChat('contract-state-remount');
    subscriber.mockClear();
    selector.mockClear();
    await act(() =>
      second.instance.messaging.addMessage(textResponse('current', 'new-mount'))
    );
    expect(subscriber).toHaveBeenCalled();
    expect(selector).toHaveBeenLastCalledWith(
      second.instance.state.get().messages.length
    );

    stopSubscriber();
    stopSelector();
    subscriber.mockClear();
    selector.mockClear();
    await act(() =>
      second.instance.messaging.addMessage(textResponse('later', 'stopped'))
    );
    expect(subscriber).not.toHaveBeenCalled();
    expect(selector).not.toHaveBeenCalled();
  });

  it('a listener added while no mount holds the chat hears it', async () => {
    const first = await removableChat('contract-state-late');
    await act(async () => first.remove());
    await pause();
    const subscriber = vi.fn();
    const selector = vi.fn();
    const stopSubscriber = first.instance.state.subscribe(subscriber);
    const stopSelector = first.instance.state.select(
      (state) => state.messages.length,
      selector
    );
    await act(() =>
      first.instance.messaging.addMessage(textResponse('away', 'while-away'))
    );
    expect(subscriber).toHaveBeenCalled();
    expect(selector).toHaveBeenLastCalledWith(1);

    const second = await removableChat('contract-state-late');
    subscriber.mockClear();
    selector.mockClear();
    await act(() =>
      second.instance.messaging.addMessage(
        textResponse('current', 'late-mount')
      )
    );
    expect(subscriber).toHaveBeenCalled();
    expect(selector).toHaveBeenLastCalledWith(2);
    stopSubscriber();
    stopSelector();
  });
});

type ReuseHost = 'ChatContainer' | 'ChatCustomElement' | ContractElementTag;

const REUSE_HOSTS: ReuseHost[] = [
  'ChatContainer',
  'ChatCustomElement',
  ...ELEMENT_TAGS,
];

let namespaceCount = 0;
/** A namespace no other case uses, so no chat in its window crosses over. */
function freshNamespace() {
  namespaceCount += 1;
  return `contract-one-instance-${namespaceCount}`;
}

/** Mounts an open chat through the named host. */
async function mountReusing(
  host: ReuseHost,
  namespace: string,
  kit: HostKit,
  lifecycle: PublicConfig['lifecycle'] = {}
): Promise<{ instance: ChatInstance; unmount: () => void }> {
  const config = {
    namespace,
    openChatByDefault: true,
    lifecycle,
    onBeforeRender: kit.onBeforeRender,
    onAfterRender: kit.onAfterRender,
    messaging: {
      skipWelcome: true,
      customSendMessage: kit.backend.customSendMessage,
    },
  };
  if (host === 'ChatContainer') {
    const { instance, unmount } = await contractChat(config);
    return { instance, unmount };
  }
  if (host === 'ChatCustomElement') {
    const { instance, unmount } = await contractCustomElementChat(config);
    return { instance, unmount };
  }
  const { instance, remove } = await contractElement(host, {
    properties: config,
  });
  return { instance, unmount: remove };
}

/** Takes a mount off the page and lets the chat release it. */
async function removeMount(mount: { unmount: () => void }) {
  await act(async () => mount.unmount());
  await pause();
}

// @covers config.lifecycle.onUnmount
// @covers config.lifecycle.releaseGraceMs config.onBeforeRender
// @covers config.onAfterRender config.messaging.customSendMessage
// @covers instance.on event.send event.receive
describe.each(REUSE_HOSTS)('the instance across remounts of %s', (host) => {
  contractSetup();

  it('hands every mount of a running chat the same instance', async () => {
    const namespace = freshNamespace();
    const kit = hostKit();
    const sent = vi.fn();
    const first = await mountReusing(host, namespace, kit);
    first.instance.on({ type: BusEventType.SEND, handler: sent });
    await act(() => first.instance.messaging.send('From the first mount'));
    await removeMount(first);

    const next = await mountReusing(host, namespace, kit);
    await act(() => next.instance.messaging.send('From the next mount'));
    expect(next.instance).toBe(first.instance);
    expect(kit.onBeforeRender).toHaveBeenCalledTimes(2);
    expect(kit.onAfterRender).toHaveBeenCalledTimes(2);
    expect(sent).toHaveBeenCalledTimes(2);
    expect(kit.backend.requests).toHaveLength(2);
    const handed = [
      ...kit.onBeforeRender.mock.calls.map(([instance]) => instance),
      ...kit.onAfterRender.mock.calls.map(([instance]) => instance),
      ...sent.mock.calls.map(([, instance]) => instance),
      ...kit.backend.requests.map(({ instance }) => instance),
    ];
    for (const instance of handed) {
      expect(instance).toBe(first.instance);
    }
  });

  it('hands a new chat a new instance once the grace window runs out', async () => {
    const namespace = freshNamespace();
    const kit = hostKit();
    const first = await mountReusing(host, namespace, kit, {
      releaseGraceMs: 0,
    });
    const received = vi.fn();
    const subscriber = vi.fn();
    first.instance.on({ type: BusEventType.RECEIVE, handler: received });
    first.instance.state.subscribe(subscriber);
    // With no grace window, the chat shuts down once the mount is gone.
    await removeMount(first);

    const next = await mountReusing(host, namespace, kit);
    expect(next.instance).not.toBe(first.instance);
    subscriber.mockClear();
    await act(() =>
      next.instance.messaging.addMessage(textResponse('A new chat', 'new'))
    );
    expect(received).not.toHaveBeenCalled();
    expect(subscriber).not.toHaveBeenCalled();
  });

  it('hands a new chat a new instance after a destroy', async () => {
    const namespace = freshNamespace();
    const kit = hostKit();
    const first = await mountReusing(host, namespace, kit, {
      onUnmount: 'destroy',
    });
    await removeMount(first);

    const next = await mountReusing(host, namespace, kit);
    expect(next.instance).not.toBe(first.instance);
  });
});

// @covers config.lifecycle.onUnmount
// @covers instance.on instance.once event.receive event.human_agent:endChat
describe('listeners on a reused chat', () => {
  contractSetup();

  it('fires a pending once a single time after the next mount adopts the chat', async () => {
    const namespace = freshNamespace();
    const kit = hostKit();
    const first = await mountReusing('cds-aichat-container', namespace, kit);
    const once = vi.fn();
    first.instance.once({ type: BusEventType.RECEIVE, handler: once });
    await removeMount(first);

    const next = await mountReusing('cds-aichat-container', namespace, kit);
    await act(() =>
      next.instance.messaging.addMessage(textResponse('One', 'one'))
    );
    await act(() =>
      next.instance.messaging.addMessage(textResponse('Two', 'two'))
    );
    expect(once).toHaveBeenCalledTimes(1);
    expect(once.mock.calls[0][1]).toBe(next.instance);
  });

  it('hears the end of an agent chat on destroy, then nothing more', async () => {
    const namespace = freshNamespace();
    const desk = fakeDesk();
    const backend = fakeBackend({ autoResolve: true });
    const first = await contractChat({
      namespace,
      lifecycle: { onUnmount: 'destroy' },
      serviceDeskFactory: desk.factory,
      serviceDesk: { skipConnectHumanAgentCard: true },
      messaging: { customSendMessage: backend.customSendMessage },
    });
    await act(() => first.instance.send('hello'));
    await addConnect(first.instance);
    await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
    await act(() => desk.callback().agentJoined(DANA));
    const heard: string[] = [];
    first.instance.on([
      {
        type: BusEventType.HUMAN_AGENT_END_CHAT,
        handler: () => {
          heard.push('endChat');
        },
      },
      {
        type: BusEventType.RECEIVE,
        handler: () => {
          heard.push('receive');
        },
      },
    ]);

    await act(async () => first.unmount());
    await waitFor(() => expect(heard).toEqual(['endChat']));

    const next = await contractChat({
      namespace,
      messaging: { customSendMessage: backend.customSendMessage },
    });
    expect(next.instance).not.toBe(first.instance);
    await act(() =>
      next.instance.messaging.addMessage(textResponse('A new chat', 'new'))
    );
    expect(heard).toEqual(['endChat']);
  });
});
