/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A shell with `lifecycle.reuseInstance` on keeps its conversation through a
 * remount, unless `lifecycle.onUnmount` destroys it, and one with it off works
 * as before.
 */

import React from 'react';
import { render, waitFor } from '@testing-library/react';

import '../../../src/web-components/cds-aichat-container';
import type ChatElement from '../../../src/web-components/cds-aichat-container/cds-aichat-container';
import { ChatContainer } from '../../../src/react/ChatContainer';
import * as chatBoot from '../../../src/chat/utils/chatBoot';
import { createChatSDK } from '../../../src/sdk';
import { chatRegistry } from '../../../src/sdk/createChatSDK';
import { ServiceManager } from '../../../src/sdk/services/ServiceManager';
import { MessageCoordinator } from '../../../src/sdk/services/messaging/MessageCoordinator';
import { resolvablePromise } from '../../../src/sdk/utils/resolvablePromise';
import type { ExtensionHosts } from '../../../src/chat/services/extensionHosts';
import type { ChatRenderer } from '../../../src/web-components/shared/react-renderer';
import { OnErrorType } from '../../../src/types/config/ErrorConfig';
import type { PublicConfig } from '../../../src/types/config/PublicConfig';
import type { ChatInstance } from '../../../src/types/instance/ChatInstance';
import type {
  ServiceDesk,
  ServiceDeskCallback,
} from '../../../src/types/config/ServiceDeskConfig';
import { MessageState } from '../../../src/types/config/MessagingConfig';
import { BusEventType } from '../../../src/types/events/eventBusTypes';
import { PanelType, ViewType } from '../../../src/types/instance/apiTypes';
import {
  type MessageResponse,
  MessageResponseTypes,
  UserType,
} from '../../../src/types/messaging/Messages';
import {
  createBaseConfig,
  setupAfterEach,
  setupBeforeEach,
} from '../../test_helpers';

/** Each mount the stub renderer was asked to draw into, by element. */
const rendered = new Set<HTMLElement>();

/** The extension hosts each element's latest render got. */
const hostsOf = new Map<HTMLElement, ExtensionHosts>();

/** A renderer that renders nothing and reports the first commit at once. */
function rendererFor(element: HTMLElement): ChatRenderer {
  return {
    mount: () => ({
      render(_App, inputs) {
        rendered.add(element);
        hostsOf.set(element, inputs.hosts);
        if (inputs.initialViewReady) {
          queueMicrotask(inputs.onInitialViewCommitted);
        }
      },
      unmount: () => {},
    }),
  };
}

let namespaceCount = 0;
/** A namespace no other test uses, so no chat in its window crosses over. */
function freshNamespace() {
  namespaceCount += 1;
  return `reuse-${namespaceCount}`;
}

/** A reuse-on config for a namespace, with a short window. */
function reuseConfig(
  namespace: string,
  config: Partial<PublicConfig> = {}
): Partial<PublicConfig> {
  return {
    namespace,
    messaging: { skipWelcome: true },
    lifecycle: { reuseInstance: true, releaseGraceMs: 2000 },
    ...config,
  };
}

function chatElement(config: Partial<PublicConfig> = {}) {
  const element = document.createElement('cds-aichat-container') as ChatElement;
  element.config = { ...createBaseConfig(), ...config };
  element.renderer = rendererFor(element);
  return element;
}

/** Lets a removed element release its mount, which it defers a microtask. */
async function flushMicrotasks(count = 10) {
  for (let i = 0; i < count; i++) {
    await Promise.resolve();
  }
}

interface Mounted {
  element: ChatElement;
  instance: ChatInstance;
}

/** Mounts a chat element and resolves once it rendered. */
async function mountElement(
  config: Partial<PublicConfig> = {},
  beforeRender?: (instance: ChatInstance) => void
): Promise<Mounted> {
  const element = chatElement(config);
  const mounted = { element } as Mounted;
  element.onBeforeRender = (value) => {
    mounted.instance = value;
    beforeRender?.(value);
  };
  element.onAfterRender = jest.fn();
  document.body.appendChild(element);
  await waitFor(() => expect(element.onAfterRender).toHaveBeenCalled(), {
    timeout: 5000,
  });
  return mounted;
}

/** Removes a mounted element and lets it release. */
async function unmount({ element }: Mounted) {
  element.remove();
  await flushMicrotasks();
}

/** The chat's own service manager, which the instance's test copy points to. */
function managerOf(instance: ChatInstance): ServiceManager {
  return (instance.serviceManager.messageCoordinator as any).serviceManager;
}

async function addMessage(instance: ChatInstance, id: string) {
  await instance.messaging.addMessage({
    id,
    output: {
      generic: [{ response_type: MessageResponseTypes.TEXT, text: id }],
    },
  });
}

/** A desk that records itself, for agent-chat cases. */
function deskFactory() {
  const desks: Array<{
    startChat: jest.Mock;
    endChat: jest.Mock;
    callback: ServiceDeskCallback;
  }> = [];
  const factory = async (parameters: { callback: ServiceDeskCallback }) => {
    const desk = {
      getName: () => 'Test desk',
      startChat: jest.fn(async () => {}),
      endChat: jest.fn(async () => {}),
      sendMessageToAgent: jest.fn(async () => {}),
      reconnect: jest.fn(async () => true),
    };
    desks.push({
      startChat: desk.startChat,
      endChat: desk.endChat,
      callback: parameters.callback,
    });
    return desk as unknown as ServiceDesk;
  };
  return { desks, factory };
}

let shutdown: jest.SpyInstance;

beforeEach(() => {
  setupBeforeEach();
  sessionStorage.clear();
  rendered.clear();
  hostsOf.clear();
  shutdown = jest.spyOn(ServiceManager.prototype, 'shutdown');
});

afterEach(() => {
  setupAfterEach();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('a remount inside the window keeps the conversation', () => {
  it('O1: keeps the transcript, in the same chat, with the same instance', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    await addMessage(first.instance, 'kept');
    const chat = managerOf(first.instance);

    await unmount(first);
    const second = await mountElement(reuseConfig(namespace));

    expect(managerOf(second.instance)).toBe(chat);
    expect(chat.isShutdown).toBe(false);
    expect(second.instance).toBe(first.instance);
    expect(second.instance.state.get().messages.map(({ id }) => id)).toEqual(
      first.instance.state.get().messages.map(({ id }) => id)
    );
    expect(
      second.instance.state.get().messages.some(({ id }) => id === 'kept')
    ).toBe(true);
    expect(shutdown).not.toHaveBeenCalled();
  });

  it('fires a pending once handler after the remount and keeps a cancelled once removed', async () => {
    const config = reuseConfig(freshNamespace());
    const first = await mountElement(config);
    const cancelled = jest.fn();
    const pending = jest.fn();
    first.instance.once([
      { type: BusEventType.VIEW_CHANGE, handler: cancelled },
      { type: BusEventType.VIEW_CHANGE, handler: pending },
    ]);
    first.instance.off({ type: BusEventType.VIEW_CHANGE, handler: cancelled });
    await unmount(first);
    const second = await mountElement(config);
    const live = jest.fn();
    second.instance.once({ type: BusEventType.VIEW_CHANGE, handler: live });
    await second.instance.changeView(ViewType.MAIN_WINDOW);
    await second.instance.changeView(ViewType.LAUNCHER);

    expect(cancelled).not.toHaveBeenCalled();
    expect(pending).toHaveBeenCalledTimes(1);
    expect(live).toHaveBeenCalledTimes(1);
  });

  it("keeps the first mount's state listeners, beside the adopting mount's, until they're removed", async () => {
    const namespace = freshNamespace();
    const config = reuseConfig(namespace);
    const first = await mountElement(config);
    const oldSubscriber = jest.fn();
    const oldSelector = jest.fn();
    const stopOldSubscriber = first.instance.state.subscribe(oldSubscriber);
    const stopOldSelector = first.instance.state.select(
      (state) => state.messages.length,
      oldSelector
    );
    await unmount(first);
    oldSubscriber.mockClear();
    oldSelector.mockClear();

    const second = await mountElement(config);
    const newSubscriber = jest.fn();
    const newSelector = jest.fn();
    second.instance.state.subscribe(newSubscriber);
    second.instance.state.select((state) => state.messages.length, newSelector);
    await addMessage(second.instance, 'adopted');

    const length = second.instance.state.get().messages.length;
    expect(oldSubscriber).toHaveBeenCalled();
    expect(oldSelector).toHaveBeenLastCalledWith(length);
    expect(newSubscriber).toHaveBeenCalled();
    expect(newSelector).toHaveBeenLastCalledWith(length);
    stopOldSubscriber();
    stopOldSelector();
    oldSubscriber.mockClear();
    oldSelector.mockClear();
    newSubscriber.mockClear();
    await addMessage(second.instance, 'still-mounted');
    expect(oldSubscriber).not.toHaveBeenCalled();
    expect(oldSelector).not.toHaveBeenCalled();
    expect(newSubscriber).toHaveBeenCalled();
  });

  it('hears through state subscriptions added on the first mount’s instance after the remount', async () => {
    const namespace = freshNamespace();
    const config = reuseConfig(namespace);
    const first = await mountElement(config);
    await unmount(first);
    const second = await mountElement(config);
    const lateSubscriber = jest.fn();
    const lateSelector = jest.fn();
    const stopSubscriber = first.instance.state.subscribe(lateSubscriber);
    const stopSelector = first.instance.state.select(
      (state) => state.messages.length,
      lateSelector
    );
    await addMessage(second.instance, 'after-late-subscribe');

    expect(lateSubscriber).toHaveBeenCalled();
    expect(lateSelector).toHaveBeenLastCalledWith(
      second.instance.state.get().messages.length
    );
    stopSubscriber();
    stopSelector();
  });

  it('O2: keeps a live agent chat, on the same desk', async () => {
    const namespace = freshNamespace();
    const { desks, factory } = deskFactory();
    const config = reuseConfig(namespace, { serviceDeskFactory: factory });
    const first = await mountElement(config);
    await first.instance.serviceDesk.startConversation();
    await waitFor(() => expect(desks).toHaveLength(1));
    await desks[0].callback.agentJoined({
      id: 'dana',
      nickname: 'Dana',
      user_type: UserType.HUMAN,
    });
    expect(first.instance.state.get().humanAgent.isConnected).toBe(true);

    await unmount(first);
    const second = await mountElement(config);

    expect(second.instance.state.get().humanAgent.isConnected).toBe(true);
    expect(desks).toHaveLength(1);
    expect(desks[0].endChat).not.toHaveBeenCalled();
  });

  it('O17: a web component moved across tasks keeps its chat', async () => {
    const namespace = freshNamespace();
    const mounted = await mountElement(reuseConfig(namespace));
    await addMessage(mounted.instance, 'moved');
    const chat = managerOf(mounted.instance);
    const firstInstance = mounted.instance;
    const other = document.createElement('div');
    document.body.appendChild(other);

    mounted.element.remove();
    await new Promise((resolve) => setTimeout(resolve, 0));
    (mounted.element.onAfterRender as jest.Mock).mockClear();
    other.appendChild(mounted.element);
    await waitFor(() =>
      expect(mounted.element.onAfterRender).toHaveBeenCalled()
    );

    expect(mounted.instance).toBe(firstInstance);
    expect(managerOf(mounted.instance)).toBe(chat);
    expect(
      mounted.instance.state.get().messages.some(({ id }) => id === 'moved')
    ).toBe(true);
  });
});

describe('the window (O8, O9)', () => {
  it('lifecycle.releaseGraceMs sets how long a released chat waits', async () => {
    const namespace = freshNamespace();
    const mounted = await mountElement(
      reuseConfig(namespace, {
        lifecycle: { reuseInstance: true, releaseGraceMs: 300 },
      })
    );
    const chat = managerOf(mounted.instance);

    await unmount(mounted);
    expect(chat.isShutdown).toBe(false);
    await waitFor(() => expect(chat.isShutdown).toBe(true), { timeout: 2000 });

    // Past the window, a mount starts a new chat.
    const next = await mountElement(reuseConfig(namespace));
    expect(managerOf(next.instance)).not.toBe(chat);
  });

  it('a mount released while its claimed chat boots lets the remount adopt it', async () => {
    const namespace = freshNamespace();
    const claim = chatRegistry.claim.bind(chatRegistry);
    const gate = resolvablePromise<void>();
    const claimed = jest
      .spyOn(chatRegistry, 'claim')
      .mockImplementationOnce((key, options) =>
        claim(key, {
          ...options,
          boot: async () => {
            await gate;
            return options.boot();
          },
        })
      );
    const element = chatElement(reuseConfig(namespace));
    element.onBeforeRender = jest.fn();
    document.body.appendChild(element);
    await waitFor(() => expect(claimed).toHaveBeenCalled());
    element.remove();
    await flushMicrotasks();

    const onError = jest.fn();
    const pending = mountElement(reuseConfig(namespace, { onError }));
    await waitFor(() => expect(claimed).toHaveBeenCalledTimes(2));
    gate.doResolve();
    const second = await pending;

    expect(onError).not.toHaveBeenCalled();
    expect(element.onBeforeRender).not.toHaveBeenCalled();
    expect(shutdown).not.toHaveBeenCalled();
    // The first mount drew nothing, so the chat opens as a new one would.
    expect(second.instance.getState().viewState).toEqual({
      launcher: true,
      mainWindow: false,
    });
  });

  it('a mount released before it claims leaves nothing behind', async () => {
    const namespace = freshNamespace();
    const original = chatBoot.bootPrebuiltChat;
    const gate = resolvablePromise<void>();
    const boot = jest
      .spyOn(chatBoot, 'bootPrebuiltChat')
      .mockImplementationOnce(async (options) => {
        await gate;
        return original(options);
      });
    const claimed = jest.spyOn(chatRegistry, 'claim');
    const element = chatElement(reuseConfig(namespace));
    element.onBeforeRender = jest.fn();
    document.body.appendChild(element);
    await waitFor(() => expect(boot).toHaveBeenCalled());
    element.remove();
    await flushMicrotasks();
    gate.doResolve();
    await flushMicrotasks(30);

    expect(claimed).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
    expect(element.onBeforeRender).not.toHaveBeenCalled();
  });
});

describe('two shells on one namespace (O12–O14)', () => {
  it('the second renders nothing and reports through onError and the console', async () => {
    const namespace = freshNamespace();
    await mountElement(reuseConfig(namespace));
    const onError = jest.fn();
    const element = chatElement(reuseConfig(namespace, { onError }));
    element.onBeforeRender = jest.fn();
    document.body.appendChild(element);

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError).toHaveBeenCalledWith({
      errorType: OnErrorType.INTEGRATION_ERROR,
      message: expect.stringContaining(`"${namespace}"`),
    });
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining(`"${namespace}"`)
    );
    await flushMicrotasks();
    expect(element.onBeforeRender).not.toHaveBeenCalled();
    expect(rendered.has(element)).toBe(false);
  });

  it('O5: two reuse-on shells with no namespace collide too', async () => {
    const config = {
      messaging: { skipWelcome: true },
      lifecycle: { reuseInstance: true },
    };
    await mountElement(config);
    const onError = jest.fn();
    const element = chatElement({ ...config, onError });
    element.onBeforeRender = jest.fn();
    document.body.appendChild(element);

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError.mock.calls[0][0].message).toContain('with no namespace');
    expect(element.onBeforeRender).not.toHaveBeenCalled();
  });

  it('two reuse-off shells on one namespace each run their own chat', async () => {
    const config = { namespace: 'shared', messaging: { skipWelcome: true } };
    const claim = jest.spyOn(chatRegistry, 'claim');
    const first = await mountElement(config);
    const second = await mountElement(config);

    await addMessage(first.instance, 'one');
    await addMessage(second.instance, 'two');

    expect(managerOf(first.instance)).not.toBe(managerOf(second.instance));
    const ids = (mounted: Mounted) =>
      mounted.instance.state.get().messages.map(({ id }) => id);
    expect(ids(first)).toEqual(['one']);
    expect(ids(second)).toEqual(['two']);
    expect(claim).not.toHaveBeenCalled();
  });

  it('only a reuse-on shell claims its namespace', async () => {
    const claim = jest.spyOn(chatRegistry, 'claim');
    await mountElement({ messaging: { skipWelcome: true } });
    expect(claim).not.toHaveBeenCalled();

    const namespace = freshNamespace();
    await mountElement(reuseConfig(namespace));
    expect(claim).toHaveBeenCalledTimes(1);
    expect(claim.mock.calls[0][0]).toBe(namespace);
  });
});

describe('a new mount starts its own view', () => {
  it('reopens what was showing, with the old mount’s panels closed', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    await first.instance.changeView(ViewType.MAIN_WINDOW);
    first.instance.customPanels.getPanel(PanelType.DEFAULT).open();
    const view = () => (managerOf(first.instance).store.getState() as any).view;
    expect(view().customPanelState.isOpen).toBe(true);

    await unmount(first);
    const second = await mountElement(reuseConfig(namespace));

    expect(second.instance.getState().viewState.mainWindow).toBe(true);
    expect(view().customPanelState.isOpen).toBe(false);
  });
});

describe('adoption replaces the config (O15)', () => {
  it('a field the new mount leaves out returns to its default', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(
      reuseConfig(namespace, {
        assistantName: 'Ada',
        header: { title: 'First' },
      })
    );
    await unmount(first);
    const second = await mountElement(reuseConfig(namespace));

    const state = managerOf(second.instance).store.getState() as any;
    expect(state.config.public.assistantName).toBe('watsonx');
    expect(state.config.public.header).toBeUndefined();
    expect(state.view.derivedConfig.header.title).toBeUndefined();
  });
});

describe('lifecycle on a web component (O18)', () => {
  it('as a JSON attribute', async () => {
    const namespace = freshNamespace();
    const element = document.createElement(
      'cds-aichat-container'
    ) as ChatElement;
    element.config = {
      ...createBaseConfig(),
      messaging: { skipWelcome: true },
    };
    element.renderer = rendererFor(element);
    element.setAttribute('namespace', namespace);
    element.setAttribute('lifecycle', '{"reuseInstance":true}');
    const claim = jest.spyOn(chatRegistry, 'claim');
    element.onAfterRender = jest.fn();
    document.body.appendChild(element);
    await waitFor(() => expect(element.onAfterRender).toHaveBeenCalled());

    expect(element.lifecycle).toEqual({ reuseInstance: true });
    expect(claim).toHaveBeenCalledWith(namespace, expect.anything());
  });

  it('as a property', async () => {
    const namespace = freshNamespace();
    const element = chatElement({ messaging: { skipWelcome: true } });
    element.namespace = namespace;
    element.lifecycle = { reuseInstance: true };
    const claim = jest.spyOn(chatRegistry, 'claim');
    element.onAfterRender = jest.fn();
    document.body.appendChild(element);
    await waitFor(() => expect(element.onAfterRender).toHaveBeenCalled());

    expect(claim).toHaveBeenCalledWith(namespace, expect.anything());
  });
});

describe('what a host sees (O19)', () => {
  /** The event types a mount sees, from onBeforeRender to its first render. */
  async function observe(config: Partial<PublicConfig>) {
    const seen: string[] = [];
    const mounted = await mountElement(config, (instance) =>
      instance.on(
        Object.values(BusEventType).map((type) => ({
          type,
          handler: () => {
            seen.push(type);
          },
        }))
      )
    );
    await flushMicrotasks();
    return { mounted, seen };
  }

  it('a reused chat fires the same events and publishes the same state as a fresh one', async () => {
    // Today's remount: a new chat on a namespace with a saved session.
    const freshConfig = {
      namespace: freshNamespace(),
      messaging: { skipWelcome: true },
    };
    await unmount(await mountElement(freshConfig));
    const fresh = await observe(freshConfig);

    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    await unmount(first);
    const reused = await observe(reuseConfig(namespace));

    expect(managerOf(reused.mounted.instance)).toBe(managerOf(first.instance));
    expect(reused.seen).toEqual(fresh.seen);
    expect(reused.mounted.instance.state.get()).toEqual(
      fresh.mounted.instance.state.get()
    );
  });

  it('a handler added twice and removed once still runs once after a remount, until removed', async () => {
    const namespace = freshNamespace();
    const handler = jest.fn();
    const first = await mountElement(reuseConfig(namespace), (instance) => {
      instance.on({ type: BusEventType.RECEIVE, handler });
      instance.on({ type: BusEventType.RECEIVE, handler });
      instance.off({ type: BusEventType.RECEIVE, handler });
    });
    await unmount(first);
    const second = await mountElement(reuseConfig(namespace));
    // A subscription through the first mount's instance reaches the chat.
    const late = jest.fn();
    first.instance.on({ type: BusEventType.RECEIVE, handler: late });

    await addMessage(second.instance, 'after');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(late).toHaveBeenCalledTimes(1);

    second.instance.off([
      { type: BusEventType.RECEIVE, handler },
      { type: BusEventType.RECEIVE, handler: late },
    ]);
    await addMessage(second.instance, 'removed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('handlers from the first mount keep running; each one runs once', async () => {
    const namespace = freshNamespace();
    const oldHandler = jest.fn();
    const oldOnce = jest.fn();
    const first = await mountElement(reuseConfig(namespace), (instance) => {
      instance.on({ type: BusEventType.RECEIVE, handler: oldHandler });
      instance.once({ type: BusEventType.RECEIVE, handler: oldOnce });
    });
    await unmount(first);

    const newHandler = jest.fn();
    const second = await mountElement(reuseConfig(namespace), (instance) =>
      instance.on({ type: BusEventType.RECEIVE, handler: newHandler })
    );
    await addMessage(second.instance, 'after');

    expect(second.instance).toBe(first.instance);
    expect(oldHandler).toHaveBeenCalledTimes(1);
    expect(oldOnce).toHaveBeenCalledTimes(1);
    expect(newHandler).toHaveBeenCalledTimes(1);
    expect(newHandler.mock.calls[0][1]).toBe(second.instance);
  });

  it('a remount adds no listeners of its own to the chat', async () => {
    const namespace = freshNamespace();
    const onAfterRender = jest.fn();
    const instances: ChatInstance[] = [];
    // The real app renders, so its own subscribers count too.
    const chatFor = (key: number) => (
      <ChatContainer
        key={key}
        {...createBaseConfig()}
        namespace={namespace}
        openChatByDefault
        messaging={{ skipWelcome: true }}
        lifecycle={{ reuseInstance: true }}
        onBeforeRender={(instance) => {
          instances.push(instance);
        }}
        onAfterRender={onAfterRender}
      />
    );
    const settle = () => new Promise((resolve) => setTimeout(resolve, 50));
    const view = render(chatFor(0));
    await waitFor(() => expect(onAfterRender).toHaveBeenCalledTimes(1), {
      timeout: 5000,
    });
    await settle();
    const chat = managerOf(instances[0]);
    const counts = () => ({
      bus: [...(chat.eventBus as any).handlersByType.values()].flat().length,
      state: (chat.publicStateService as any).listeners.size,
    });
    const afterFirstMount = counts();

    for (let remount = 1; remount <= 3; remount++) {
      view.rerender(chatFor(remount));
      await waitFor(
        () => expect(onAfterRender).toHaveBeenCalledTimes(remount + 1),
        { timeout: 5000 }
      );
      await settle();
    }

    expect(managerOf(instances[3])).toBe(chat);
    expect(counts()).toEqual(afterFirstMount);
    view.unmount();
  });
});

describe('a namespace change on a reuse-on shell', () => {
  it('moves the chat, so a mount on the old namespace starts a new one', async () => {
    const from = freshNamespace();
    const to = freshNamespace();
    const mounted = await mountElement(reuseConfig(from));
    const chat = managerOf(mounted.instance);

    mounted.element.namespace = to;
    await waitFor(() =>
      expect(chat.store.getState().config.public.namespace).toBe(to)
    );
    const other = await mountElement(reuseConfig(from));

    expect(managerOf(other.instance)).not.toBe(chat);
  });

  it('onto a held namespace reports and changes nothing', async () => {
    const held = freshNamespace();
    const own = freshNamespace();
    await mountElement(reuseConfig(held));
    const onError = jest.fn();
    const mounted = await mountElement(reuseConfig(own, { onError }));
    const chat = managerOf(mounted.instance);

    mounted.element.namespace = held;
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));

    expect(onError.mock.calls[0][0].errorType).toBe(
      OnErrorType.INTEGRATION_ERROR
    );
    expect(chat.store.getState().config.public.namespace).toBe(own);
  });
});

describe('a prebuilt chat and an SDK chat never adopt each other', () => {
  it('an SDK create in a released prebuilt chat’s window starts its own', async () => {
    const namespace = freshNamespace();
    const mounted = await mountElement(reuseConfig(namespace));
    const prebuilt = managerOf(mounted.instance);
    await unmount(mounted);

    const handle = await createChatSDK({
      namespace,
      messaging: { skipWelcome: true },
    });

    expect(prebuilt.isShutdown).toBe(true);
    expect(handle.state.get().messages).toEqual([]);
    handle.destroy();
  });

  it('an SDK create on a mounted reuse-on shell’s namespace rejects', async () => {
    const namespace = freshNamespace();
    await mountElement(reuseConfig(namespace));

    await expect(createChatSDK({ namespace })).rejects.toThrow(
      `"${namespace}"`
    );
  });
});

/** The desk a chat's agent service holds now. */
function deskOf(chat: ServiceManager) {
  return (chat.humanAgentService as any).serviceDesk;
}

/** A desk whose factory call waits until the test lets it finish. */
function deferredDeskFactory() {
  const gate = resolvablePromise<void>();
  const desk = {
    getName: () => 'Old desk',
    startChat: jest.fn(async () => {}),
    endChat: jest.fn(async () => {}),
    sendMessageToAgent: jest.fn(async () => {}),
    reconnect: jest.fn(async () => true),
  };
  let callback: ServiceDeskCallback;
  const factory = jest.fn(
    async (parameters: { callback: ServiceDeskCallback }) => {
      callback = parameters.callback;
      await gate;
      return desk as unknown as ServiceDesk;
    }
  );
  return { desk, factory, gate, callback: () => callback };
}

describe('a new desk factory during the main window’s first load (O16)', () => {
  it('a saved agent chat reconnects on the old desk, then the chat moves to the new one', async () => {
    const namespace = freshNamespace();
    // A reuse-off chat leaves an agent chat connected in the saved session,
    // as a page reload would.
    const saved = deskFactory();
    const before = await mountElement({
      namespace,
      messaging: { skipWelcome: true },
      serviceDeskFactory: saved.factory,
    });
    await before.instance.changeView(ViewType.MAIN_WINDOW);
    await before.instance.serviceDesk.startConversation();
    await waitFor(() => expect(saved.desks).toHaveLength(1));
    await saved.desks[0].callback.agentJoined({
      id: 'dana',
      nickname: 'Dana',
      user_type: UserType.HUMAN,
    });
    const savedChat = managerOf(before.instance);
    await unmount(before);
    // A repeat call returns the shutdown already running.
    await savedChat.shutdown();

    // The reuse-on chat opens its saved window, and its agent service waits on
    // the first factory.
    const old = deferredDeskFactory();
    const first = await mountElement(
      reuseConfig(namespace, { serviceDeskFactory: old.factory })
    );
    await waitFor(() => expect(old.factory).toHaveBeenCalledTimes(1));
    const chat = managerOf(first.instance);
    await unmount(first);

    const next = deskFactory();
    const second = await mountElement(
      reuseConfig(namespace, { serviceDeskFactory: next.factory })
    );
    expect(managerOf(second.instance)).toBe(chat);
    old.gate.doResolve();

    await waitFor(() => expect(old.desk.reconnect).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(second.instance.state.get().humanAgent.isReconnecting).toBe(false)
    );
    expect(second.instance.state.get().humanAgent.isConnected).toBe(true);
    // The live agent chat keeps its desk.
    expect(next.desks).toHaveLength(0);
    expect(deskOf(chat)).toBe(old.desk);

    await second.instance.serviceDesk.endConversation();

    expect(old.desk.endChat).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(next.desks).toHaveLength(1));
    await waitFor(() =>
      expect(chat.humanAgentService.serviceDeskFactory).toBe(next.factory)
    );
    expect(deskOf(chat)).not.toBe(old.desk);
  });

  it('with no saved agent chat, the chat ends on the new desk', async () => {
    const namespace = freshNamespace();
    const old = deferredDeskFactory();
    const first = await mountElement(
      reuseConfig(namespace, { serviceDeskFactory: old.factory })
    );
    await first.instance.changeView(ViewType.MAIN_WINDOW);
    await waitFor(() => expect(old.factory).toHaveBeenCalledTimes(1));
    const chat = managerOf(first.instance);
    await unmount(first);

    const next = deskFactory();
    const second = await mountElement(
      reuseConfig(namespace, { serviceDeskFactory: next.factory })
    );
    old.gate.doResolve();
    await flushMicrotasks(30);

    await waitFor(() => expect(next.desks).toHaveLength(1));
    expect(chat.humanAgentService.serviceDeskFactory).toBe(next.factory);
    expect(deskOf(chat)).not.toBe(old.desk);

    await second.instance.serviceDesk.startConversation();
    await waitFor(() => expect(next.desks[0].startChat).toHaveBeenCalled());
    expect(old.desk.startChat).not.toHaveBeenCalled();
    expect(old.desk.reconnect).not.toHaveBeenCalled();
  });
});

/** A response with one user-defined item, under a custom footer. */
function userDefinedResponse(id: string): MessageResponse {
  return {
    id,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.USER_DEFINED,
          user_defined: { id },
          message_item_options: {
            custom_footer_slot: { slot_name: `footer-${id}`, is_on: true },
          },
        },
      ],
    },
  };
}

/** The slot name the chat gave a message's first item. */
function slotOf(chat: ServiceManager, messageID: string) {
  const item = Object.values(chat.store.getState().allMessageItemsByID).find(
    (local) => local.fullMessageID === messageID
  );
  return chat.userDefinedElementRegistry.get(item?.ui_state.id)?.slotName;
}

describe('slots reach the view that adopts the chat', () => {
  it('a view that detaches during a host-awaited history replay leaves every slot to the next', async () => {
    const namespace = freshNamespace();
    const history = ['history-1', 'history-2'].map((id) => ({
      message: userDefinedResponse(id),
      time: new Date().toISOString(),
    }));
    const replaying = resolvablePromise<void>();
    const gate = resolvablePromise<void>();
    const first = await mountElement(
      reuseConfig(namespace, {
        messaging: {
          skipWelcome: true,
          customLoadHistory: async () => history,
        },
      }),
      (instance) =>
        instance.on({
          type: BusEventType.USER_DEFINED_RESPONSE,
          handler: () => {
            replaying.doResolve();
            return gate;
          },
        })
    );
    const chat = managerOf(first.instance);
    const oldHosts = hostsOf.get(first.element);
    await first.instance.changeView(ViewType.MAIN_WINDOW);
    await replaying;

    await unmount(first);
    const oldRecords = oldHosts.getSnapshot();
    const second = await mountElement(
      reuseConfig(namespace, {
        messaging: {
          skipWelcome: true,
          customLoadHistory: async () => history,
        },
      })
    );
    gate.doResolve();
    await waitFor(() =>
      expect(
        Object.keys(hostsOf.get(second.element).getSnapshot().customFooter)
      ).toHaveLength(2)
    );

    const records = hostsOf.get(second.element).getSnapshot();
    const slots = ['history-1', 'history-2'].map((id) => slotOf(chat, id));
    expect(slots.every(Boolean)).toBe(true);
    expect(Object.keys(records.userDefinedResponse).sort()).toEqual(
      [...slots].sort()
    );
    expect(Object.keys(records.customFooter).sort()).toEqual([
      'footer-history-1',
      'footer-history-2',
    ]);
    // The old view kept what it had at detach.
    expect(oldHosts.getSnapshot()).toBe(oldRecords);
  });

  it('a released chat’s slots from inside the window show in the adopting view', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    await first.instance.changeView(ViewType.MAIN_WINDOW);
    const chat = managerOf(first.instance);
    await unmount(first);

    await first.instance.messaging.addMessage(userDefinedResponse('in-window'));
    const second = await mountElement(reuseConfig(namespace));

    const records = () => hostsOf.get(second.element).getSnapshot();
    await waitFor(() => expect(slotOf(chat, 'in-window')).toBeTruthy());
    const slot = slotOf(chat, 'in-window');
    await waitFor(() =>
      expect(Object.keys(records().userDefinedResponse)).toEqual([slot])
    );
    expect(Object.keys(records().customFooter)).toEqual(['footer-in-window']);
  });

  it('a reasoning step’s user-defined item from the window shows in the adopting view', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    await first.instance.changeView(ViewType.MAIN_WINDOW);
    const chat = managerOf(first.instance);
    await unmount(first);

    const reasoned: MessageResponse = {
      id: 'reasoned',
      output: {
        generic: [{ response_type: MessageResponseTypes.TEXT, text: 'Done' }],
      },
      message_options: {
        reasoning: {
          content: [
            {
              response_type: MessageResponseTypes.USER_DEFINED,
              user_defined: { id: 'reasoning-card' },
            },
          ],
        },
      },
    };
    const fired: Array<string | undefined> = [];
    chat.eventBus.on({
      type: BusEventType.USER_DEFINED_RESPONSE,
      handler: ({ data }: any) => fired.push(data.slot),
    });
    await first.instance.messaging.addMessage(reasoned);
    await waitFor(() => expect(fired).toEqual([undefined]));
    const second = await mountElement(reuseConfig(namespace));

    await waitFor(() => expect(fired.filter(Boolean)).toHaveLength(1));
    const [slot] = fired.filter(Boolean);
    await waitFor(() =>
      expect(
        Object.keys(
          hostsOf.get(second.element).getSnapshot().userDefinedResponse
        )
      ).toEqual([slot])
    );
  });

  it('a response still streaming in the window keeps its state', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    await first.instance.changeView(ViewType.MAIN_WINDOW);
    const chat = managerOf(first.instance);
    await unmount(first);

    await first.instance.messaging.upsertMessage(
      'streaming',
      MessageState.STREAMING,
      () => userDefinedResponse('streaming')
    );
    const second = await mountElement(reuseConfig(namespace));

    await waitFor(() => expect(slotOf(chat, 'streaming')).toBeTruthy());
    const slot = slotOf(chat, 'streaming');
    await waitFor(() =>
      expect(
        hostsOf.get(second.element).getSnapshot().userDefinedResponse[slot]
          ?.state
      ).toBe(MessageState.STREAMING)
    );
  });

  it('a handler that throws on the replayed response still lets the chat render', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    await first.instance.changeView(ViewType.MAIN_WINDOW);
    await unmount(first);
    await first.instance.messaging.addMessage(userDefinedResponse('throws'));

    const failing = jest.fn(() => {
      throw new Error('host handler failed');
    });
    const second = await mountElement(reuseConfig(namespace), (instance) =>
      instance.on({
        type: BusEventType.USER_DEFINED_RESPONSE,
        handler: failing,
      })
    );

    await waitFor(() => expect(failing).toHaveBeenCalled());
    expect(second.element.onAfterRender).toHaveBeenCalled();
  });

  it('an item named before release and updated in the window shows its update', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    await first.instance.changeView(ViewType.MAIN_WINDOW);
    const chat = managerOf(first.instance);
    const upsert = (state: MessageState) =>
      first.instance.messaging.upsertMessage('updated', state, () =>
        userDefinedResponse('updated')
      );
    await upsert(MessageState.STREAMING);
    const slot = slotOf(chat, 'updated');
    expect(slot).toBeTruthy();
    await unmount(first);

    await upsert(MessageState.COMPLETE);
    const second = await mountElement(reuseConfig(namespace));

    await waitFor(() =>
      expect(
        hostsOf.get(second.element).getSnapshot().userDefinedResponse[slot]
          ?.state
      ).toBe(MessageState.COMPLETE)
    );
    expect(slotOf(chat, 'updated')).toBe(slot);
  });
});

describe('lifecycle.onUnmount', () => {
  /** A reuse-on mount whose host saw the agent chat's end events. */
  async function mountWithAgent(config: Partial<PublicConfig>) {
    const { desks, factory } = deskFactory();
    const seen: string[] = [];
    const record = (event: { type: string }) => {
      seen.push(event.type);
    };
    const mounted = await mountElement(
      { ...config, serviceDeskFactory: factory },
      (instance) =>
        instance.on([
          { type: BusEventType.HUMAN_AGENT_PRE_END_CHAT, handler: record },
          { type: BusEventType.HUMAN_AGENT_END_CHAT, handler: record },
        ])
    );
    await mounted.instance.serviceDesk.startConversation();
    await waitFor(() => expect(desks).toHaveLength(1));
    await desks[0].callback.agentJoined({
      id: 'dana',
      nickname: 'Dana',
      user_type: UserType.HUMAN,
    });
    const chat = managerOf(mounted.instance);
    const sessionKey = chat.userSessionStorageService.getSessionKey();
    expect(sessionStorage.getItem(sessionKey)).toContain('"isConnected":true');
    return { mounted, chat, desk: desks[0], seen, sessionKey };
  }

  it("O15: 'destroy' ends the agent chat, which the host's handlers see, and clears the saved session", async () => {
    const namespace = freshNamespace();
    const config = reuseConfig(namespace, {
      lifecycle: { reuseInstance: true, onUnmount: 'destroy' },
    });
    const { mounted, chat, desk, seen, sessionKey } =
      await mountWithAgent(config);

    await unmount(mounted);
    await chat.shutdown();

    expect(chat.isDestroyed).toBe(true);
    expect(desk.endChat).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([
      BusEventType.HUMAN_AGENT_PRE_END_CHAT,
      BusEventType.HUMAN_AGENT_END_CHAT,
    ]);
    expect(sessionStorage.getItem(sessionKey)).toBeNull();
    // Inside what would be the window, a remount starts a new chat.
    const next = await mountElement(reuseConfig(namespace));
    expect(managerOf(next.instance)).not.toBe(chat);
    expect(next.instance.state.get().humanAgent.isConnected).toBe(false);
  });

  it.each([
    ['the default', undefined],
    ["'release'", 'release' as const],
  ])(
    'O16: %s keeps the chat and its agent chat for a remount',
    async (_name, onUnmount) => {
      const namespace = freshNamespace();
      const config = reuseConfig(namespace, {
        lifecycle: { reuseInstance: true, onUnmount },
      });
      const { mounted, chat, desk, seen, sessionKey } =
        await mountWithAgent(config);

      await unmount(mounted);
      const next = await mountElement(config);

      expect(managerOf(next.instance)).toBe(chat);
      expect(chat.isShutdown).toBe(false);
      expect(next.instance.state.get().humanAgent.isConnected).toBe(true);
      expect(desk.endChat).not.toHaveBeenCalled();
      expect(seen).toEqual([]);
      expect(sessionStorage.getItem(sessionKey)).toContain(
        '"isConnected":true'
      );
    }
  );

  it("with reuse off, 'destroy' does nothing: the chat shuts down and keeps its saved session", async () => {
    const destroy = jest.spyOn(ServiceManager.prototype, 'destroy');
    const { mounted, chat, desk, seen, sessionKey } = await mountWithAgent({
      namespace: freshNamespace(),
      messaging: { skipWelcome: true },
      lifecycle: { onUnmount: 'destroy' },
    });

    await unmount(mounted);
    await chat.shutdown();

    expect(destroy).not.toHaveBeenCalled();
    expect(chat.isDestroyed).toBe(false);
    expect(desk.endChat).not.toHaveBeenCalled();
    expect(seen).toEqual([]);
    expect(sessionStorage.getItem(sessionKey)).toContain('"isConnected":true');
  });

  it('a change to it before removal counts', async () => {
    const namespace = freshNamespace();
    const mounted = await mountElement(reuseConfig(namespace));
    const chat = managerOf(mounted.instance);

    mounted.element.config = {
      ...mounted.element.config,
      lifecycle: { reuseInstance: true, onUnmount: 'destroy' },
    };
    await waitFor(() =>
      expect(chat.store.getState().config.public.lifecycle?.onUnmount).toBe(
        'destroy'
      )
    );
    await unmount(mounted);

    expect(chat.isDestroyed).toBe(true);
  });

  it('a change during onBeforeRender, before the chat has the config, counts', async () => {
    const namespace = freshNamespace();
    const held = resolvablePromise<void>();
    const element = chatElement(reuseConfig(namespace));
    let chat: ServiceManager;
    element.onBeforeRender = async (instance) => {
      chat = managerOf(instance);
      element.lifecycle = { reuseInstance: true, onUnmount: 'destroy' };
      element.remove();
      await held;
    };
    document.body.appendChild(element);
    await waitFor(() => expect(chat).toBeDefined());
    await flushMicrotasks();

    expect(chat.store.getState().config.public.lifecycle?.onUnmount).toBe(
      undefined
    );
    expect(chat.isDestroyed).toBe(true);
    held.doResolve();
    await chat.shutdown();
    const next = await mountElement(reuseConfig(namespace));
    expect(managerOf(next.instance)).not.toBe(chat);
  });

  it("a mount removed while its chat boots destroys it once it's ready", async () => {
    const namespace = freshNamespace();
    const destroy = jest.spyOn(ServiceManager.prototype, 'destroy');
    const claim = chatRegistry.claim.bind(chatRegistry);
    const gate = resolvablePromise<void>();
    let booted: Promise<ServiceManager>;
    const claimed = jest
      .spyOn(chatRegistry, 'claim')
      .mockImplementationOnce((key, options) =>
        claim(key, {
          ...options,
          boot: () => {
            booted = gate.then(() => options.boot());
            return booted;
          },
        })
      );
    const config = reuseConfig(namespace, {
      lifecycle: { reuseInstance: true, onUnmount: 'destroy' },
    });
    const element = chatElement(config);
    element.onBeforeRender = jest.fn();
    document.body.appendChild(element);
    await waitFor(() => expect(claimed).toHaveBeenCalled());
    element.remove();
    await flushMicrotasks();

    // A remount claims the namespace at once, without colliding, and boots
    // after the destroyed chat shuts down.
    const onError = jest.fn();
    const pending = mountElement(reuseConfig(namespace, { onError }));
    await waitFor(() => expect(claimed).toHaveBeenCalledTimes(2));
    gate.doResolve();
    const second = await pending;
    const first = await booted;
    await first.shutdown();

    expect(first.isDestroyed).toBe(true);
    expect(destroy).toHaveBeenCalledTimes(1);
    expect(managerOf(second.instance)).not.toBe(first);
    expect(element.onBeforeRender).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  });

  it('a mount removed while its chat boots still logs a failed boot', async () => {
    const namespace = freshNamespace();
    const claim = chatRegistry.claim.bind(chatRegistry);
    const gate = resolvablePromise<void>();
    const failure = new Error('The desk is down.');
    const claimed = jest
      .spyOn(chatRegistry, 'claim')
      .mockImplementationOnce((key, options) =>
        claim(key, {
          ...options,
          boot: async () => {
            await gate;
            return options.boot();
          },
        })
      );
    const element = chatElement(
      reuseConfig(namespace, {
        lifecycle: { reuseInstance: true, onUnmount: 'destroy' },
      })
    );
    document.body.appendChild(element);
    await waitFor(() => expect(claimed).toHaveBeenCalled());
    element.remove();
    await flushMicrotasks();
    // The real boot fails after its services exist.
    jest
      .spyOn(MessageCoordinator.prototype, 'onInstanceReady')
      .mockImplementationOnce(() => {
        throw failure;
      });
    gate.doResolve();

    await waitFor(() =>
      expect(console.error).toHaveBeenCalledWith(
        'Error initializing chat:',
        failure
      )
    );
    (console.error as jest.Mock).mockClear();
  });

  it('a mount removed while it adopts a chat destroys that chat', async () => {
    const namespace = freshNamespace();
    const first = await mountElement(reuseConfig(namespace));
    const chat = managerOf(first.instance);
    await unmount(first);

    const claim = chatRegistry.claim.bind(chatRegistry);
    const gate = resolvablePromise<void>();
    const claimed = jest
      .spyOn(chatRegistry, 'claim')
      .mockImplementationOnce((key, options) =>
        claim(key, {
          ...options,
          adopt: async (adopted) => {
            await gate;
            return options.adopt(adopted);
          },
        })
      );
    const element = chatElement(
      reuseConfig(namespace, {
        lifecycle: { reuseInstance: true, onUnmount: 'destroy' },
      })
    );
    element.onBeforeRender = jest.fn();
    document.body.appendChild(element);
    await waitFor(() => expect(claimed).toHaveBeenCalled());
    element.remove();
    await flushMicrotasks();
    await chat.shutdown();

    expect(chat.isDestroyed).toBe(true);
    gate.doResolve();
    await flushMicrotasks(30);
    expect(element.onBeforeRender).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
    const next = await mountElement(reuseConfig(namespace));
    expect(managerOf(next.instance)).not.toBe(chat);
  });

  it("a ChatContainer key change with 'destroy' starts a new chat", async () => {
    const namespace = freshNamespace();
    const onAfterRender = jest.fn();
    const instances: ChatInstance[] = [];
    const chatFor = (user: string) => (
      <ChatContainer
        key={user}
        {...createBaseConfig()}
        namespace={namespace}
        messaging={{ skipWelcome: true }}
        lifecycle={{ reuseInstance: true, onUnmount: 'destroy' }}
        onBeforeRender={(instance) => {
          instances.push(instance);
        }}
        onAfterRender={onAfterRender}
      />
    );
    const view = render(chatFor('ada'));
    await waitFor(() => expect(onAfterRender).toHaveBeenCalledTimes(1), {
      timeout: 8000,
    });
    await addMessage(instances[0], 'ada-only');
    const firstChat = managerOf(instances[0]);

    view.rerender(chatFor('grace'));
    await waitFor(() => expect(onAfterRender).toHaveBeenCalledTimes(2), {
      timeout: 8000,
    });

    expect(firstChat.isDestroyed).toBe(true);
    expect(managerOf(instances[1])).not.toBe(firstChat);
    expect(
      instances[1].state.get().messages.some(({ id }) => id === 'ada-only')
    ).toBe(false);
    view.unmount();
  }, 30000);
});
