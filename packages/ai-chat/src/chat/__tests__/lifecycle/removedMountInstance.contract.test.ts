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
  BusEventType,
  type ChatInstance,
  type PublicConfig,
  textToDoc,
  ViewType,
} from '../../../aiChatEntry';
import {
  type ContractElementTag,
  ELEMENT_TAGS,
  type FakeBackend,
  changeView,
  contractChat,
  contractElement,
  contractSetup,
  fakeBackend,
  inputField,
  mainPanelText,
  textResponse,
} from '../helpers/contract';

type HostName = 'ChatContainer' | ContractElementTag;

const HOSTS: HostName[] = ['ChatContainer', ...ELEMENT_TAGS];

interface Mount {
  instance: ChatInstance;
  unmount: () => void;
}

let namespaceCount = 0;
/** A namespace no other case uses, so no chat in its window crosses over. */
function freshNamespace() {
  namespaceCount += 1;
  return `removed-mount-${namespaceCount}`;
}

/** Mounts an open chat with reuse on through the named host. */
async function mountReusing(
  host: HostName,
  namespace: string,
  backend: FakeBackend,
  lifecycle: PublicConfig['lifecycle'] = {}
): Promise<Mount> {
  const config: PublicConfig = {
    namespace,
    openChatByDefault: true,
    lifecycle: { reuseInstance: true, ...lifecycle },
    messaging: {
      skipWelcome: true,
      customSendMessage: backend.customSendMessage,
    },
  };
  if (host === 'ChatContainer') {
    const { instance, unmount } = await contractChat(config);
    return { instance, unmount };
  }
  const { instance, remove } = await contractElement(host, {
    properties: { ...config },
  });
  return { instance, unmount: remove };
}

const remove = (mount: Mount) => act(async () => mount.unmount());

const messageIDs = (instance: ChatInstance) =>
  instance.state.get().messages.map(({ id }) => id);

// @covers config.lifecycle.reuseInstance instance.state.get
// @covers instance.messaging.addMessage instance.messaging.send
// @covers instance.messaging.restartConversation instance.changeView
// @covers instance.input.updateContent instance.on instance.state.subscribe
describe.each(HOSTS)('the instance of a removed %s, with reuse on', (host) => {
  contractSetup();

  const mounts: Mount[] = [];
  const mount = async (...args: Parameters<typeof mountReusing>) => {
    const mounted = await mountReusing(...args);
    mounts.push(mounted);
    return mounted;
  };
  afterEach(async () => {
    for (const mounted of mounts.splice(0)) {
      await remove(mounted);
    }
  });

  it('adds and sends messages while the chat waits for its next mount', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend);
    await remove(removed);

    await act(() =>
      removed.instance.messaging.addMessage(textResponse('While away', 'away'))
    );
    await act(() => removed.instance.messaging.send('Sent while away'));
    expect(backend.texts()).toEqual(['Sent while away']);

    const next = await mount(host, namespace, backend);
    expect(next.instance).toBe(removed.instance);
    expect(messageIDs(next.instance)).toEqual([
      'away',
      backend.requests[0].request.id,
    ]);
    await waitFor(() => expect(mainPanelText()).toContain('While away'));
  });

  it('reads and changes the conversation the next mount shows', async () => {
    const namespace = freshNamespace();
    const firstBackend = fakeBackend({ autoResolve: true });
    const nextBackend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, firstBackend);
    await remove(removed);
    const next = await mount(host, namespace, nextBackend);

    await act(() =>
      removed.instance.messaging.addMessage(textResponse('From before', 'old'))
    );
    expect(messageIDs(next.instance)).toEqual(['old']);
    expect(removed.instance.state.get()).toBe(next.instance.state.get());
    await waitFor(() => expect(mainPanelText()).toContain('From before'));

    // The send uses the next mount's config, and hands over its instance.
    await act(() => removed.instance.messaging.send('Late send'));
    expect(firstBackend.texts()).toEqual([]);
    expect(nextBackend.texts()).toEqual(['Late send']);
    expect(nextBackend.requests[0].instance).toBe(next.instance);

    await act(() => removed.instance.messaging.restartConversation());
    expect(messageIDs(next.instance)).toEqual([]);
  });

  it('drives the view and input of the next mount', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend);
    await remove(removed);
    const next = await mount(host, namespace, backend);
    await waitFor(() =>
      expect(next.instance.state.get().viewState.mainWindow).toBe(true)
    );

    await act(async () => {
      await removed.instance.input.updateContent(() =>
        textToDoc('Typed from before')
      );
    });
    expect(next.instance.state.get().input.rawValue).toBe('Typed from before');
    await waitFor(() => expect(inputField().value).toBe('Typed from before'));

    await act(async () => {
      removed.instance.customPanels.getPanel().open();
    });
    expect(next.instance.state.get().customPanels.default.isOpen).toBe(true);

    await changeView(removed.instance, ViewType.LAUNCHER);
    expect(next.instance.state.get().viewState).toMatchObject({
      launcher: true,
      mainWindow: false,
    });
  });

  it('keeps its writeable elements, and their content, for the next mount', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend);
    const before = { ...removed.instance.writeableElements };
    const names = Object.keys(before) as (keyof typeof before)[];
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      const content = document.createElement('span');
      content.textContent = `Content for ${name}`;
      before[name].replaceChildren(content);
    }
    await remove(removed);
    const next = await mount(host, namespace, backend);

    for (const name of names) {
      expect(next.instance.writeableElements[name]).toBe(before[name]);
      expect(before[name].isConnected).toBe(true);
      expect(before[name].textContent).toBe(`Content for ${name}`);
    }
  });

  it('keeps hearing, through listeners added before or after removal, until the chat shuts down', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend);
    const heard: string[] = [];
    const count = (entry: string) =>
      heard.filter((each) => each === entry).length;
    const listen = (when: string) => {
      removed.instance.on({
        type: BusEventType.RECEIVE,
        handler: () => {
          heard.push(`${when} on`);
        },
      });
      removed.instance.once({
        type: BusEventType.RECEIVE,
        handler: () => {
          heard.push(`${when} once`);
        },
      });
      removed.instance.state.subscribe(() => heard.push(`${when} subscribe`));
      removed.instance.state.select(
        (state) => state.messages.length,
        () => heard.push(`${when} select`)
      );
    };
    listen('before');
    await act(() =>
      removed.instance.messaging.addMessage(textResponse('Mounted', 'mounted'))
    );
    expect(heard).toEqual(
      expect.arrayContaining([
        'before on',
        'before once',
        'before subscribe',
        'before select',
      ])
    );
    await remove(removed);
    heard.length = 0;
    listen('after');

    // With no grace window, removing the next mount shuts the chat down.
    const next = await mount(host, namespace, backend, { releaseGraceMs: 0 });
    const nextHeard = vi.fn();
    next.instance.on({ type: BusEventType.RECEIVE, handler: nextHeard });
    await act(() =>
      removed.instance.messaging.addMessage(textResponse('Later', 'later'))
    );
    expect(nextHeard).toHaveBeenCalledTimes(1);
    expect(nextHeard.mock.calls[0][1]).toBe(removed.instance);
    expect(heard).toEqual(
      expect.arrayContaining([
        'before subscribe',
        'before select',
        'after subscribe',
        'after select',
      ])
    );
    expect(count('before on')).toBe(1);
    expect(count('before once')).toBe(0);
    expect(count('after on')).toBe(1);
    expect(count('after once')).toBe(1);

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await act(async () => {
      next.unmount();
      await vi.advanceTimersByTimeAsync(0);
    });
    vi.useRealTimers();
    heard.length = 0;
    const fresh = await mount(host, namespace, backend);
    expect(fresh.instance).not.toBe(removed.instance);
    await act(() =>
      fresh.instance.messaging.addMessage(textResponse('A new chat', 'new'))
    );
    expect(heard).toEqual([]);
  });

  it('resolves and reaches no chat once the grace window runs out', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend, {
      releaseGraceMs: 0,
    });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await act(async () => {
      removed.unmount();
      await vi.advanceTimersByTimeAsync(0);
    });
    vi.useRealTimers();
    const next = await mount(host, namespace, backend);

    await act(async () => {
      await expect(
        removed.instance.messaging.addMessage(textResponse('Too late', 'late'))
      ).resolves.toBeUndefined();
      await expect(
        removed.instance.messaging.send('Too late')
      ).resolves.toBeUndefined();
    });
    expect(messageIDs(next.instance)).toEqual([]);
    expect(backend.texts()).toEqual([]);
  });
});
