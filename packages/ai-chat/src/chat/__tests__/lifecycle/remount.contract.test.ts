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
  ChatInstance,
  type LifecycleConfig,
  ViewType,
} from '../../../aiChatEntry';
import {
  ContractElementTag,
  ELEMENT_TAGS,
  FakeBackend,
  WELCOME,
  changeView,
  contractChat,
  contractElement,
  contractSetup,
  countChatReady,
  fakeBackend,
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
// C14: main remounts a fresh chat; reuse layers keep the same listener boundary.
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

  it('drops old state listeners while the current mount keeps its listeners', async () => {
    const first = await removableChat('contract-state-remount');
    const oldSubscriber = vi.fn();
    const oldSelector = vi.fn();
    const stopOldSubscriber = first.instance.state.subscribe(oldSubscriber);
    const stopOldSelector = first.instance.state.select(
      (state) => state.messages.length,
      oldSelector
    );
    await act(async () => first.remove());
    await pause();
    oldSubscriber.mockClear();
    oldSelector.mockClear();

    const second = await removableChat('contract-state-remount');
    const newSubscriber = vi.fn();
    const newSelector = vi.fn();
    second.instance.state.subscribe(newSubscriber);
    second.instance.state.select((state) => state.messages.length, newSelector);
    await act(() =>
      second.instance.messaging.addMessage(textResponse('current', 'new-mount'))
    );

    expect(oldSubscriber).not.toHaveBeenCalled();
    expect(oldSelector).not.toHaveBeenCalled();
    expect(newSubscriber).toHaveBeenCalled();
    expect(newSelector).toHaveBeenLastCalledWith(
      second.instance.state.get().messages.length
    );
    stopOldSubscriber();
    stopOldSelector();
  });

  it('keeps late listeners on the removed instance out of the current chat', async () => {
    const first = await removableChat('contract-state-late');
    await act(async () => first.remove());
    await pause();
    const second = await removableChat('contract-state-late');
    const oldSubscriber = vi.fn();
    const oldSelector = vi.fn();
    const stopSubscriber = first.instance.state.subscribe(oldSubscriber);
    const stopSelector = first.instance.state.select(
      (state) => state.messages.length,
      oldSelector
    );
    await act(() =>
      second.instance.messaging.addMessage(
        textResponse('current', 'late-mount')
      )
    );

    expect(oldSubscriber).not.toHaveBeenCalled();
    expect(oldSelector).not.toHaveBeenCalled();
    expect(() => {
      stopSubscriber();
      stopSelector();
    }).not.toThrow();
  });
});
