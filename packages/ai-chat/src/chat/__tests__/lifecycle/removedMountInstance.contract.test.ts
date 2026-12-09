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
  ViewType,
} from '../../../aiChatEntry';
import {
  type ContractElementTag,
  DANA,
  ELEMENT_TAGS,
  type FakeBackend,
  addConnect,
  changeView,
  contractChat,
  contractElement,
  contractSetup,
  fakeBackend,
  fakeDesk,
  inputField,
  mainPanelText,
  removePastWindow,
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

/** Mounts an open chat through the named host. */
async function mountReusing(
  host: HostName,
  namespace: string,
  backend: FakeBackend,
  lifecycle: PublicConfig['lifecycle'] = {},
  extra: Partial<PublicConfig> = {}
): Promise<Mount> {
  const config: PublicConfig = {
    ...extra,
    namespace,
    openChatByDefault: true,
    lifecycle: { ...lifecycle },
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

// @covers config.lifecycle.releaseGraceMs instance.state.get
// @covers instance.messaging.addMessage instance.messaging.send
// @covers instance.messaging.restartConversation instance.changeView
// @covers instance.input.updateRawValue instance.on instance.state.subscribe
// @covers instance.off instance.updateIsChatLoadingCounter config.lifecycle.onUnmount
// @covers event.human_agent:endChat config.messaging.customSendMessage
// @covers instance.requestFocus instance.customPanels
describe.each(HOSTS)('the instance of a removed %s', (host) => {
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
      removed.instance.input.updateRawValue(() => 'Typed from before');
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

  it('rejects promise calls once the grace window runs out, naming each', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend, {
      releaseGraceMs: 0,
    });
    await removePastWindow(removed.unmount);
    const next = await mount(host, namespace, backend);

    await act(async () => {
      await expect(
        removed.instance.messaging.addMessage(textResponse('Too late', 'late'))
      ).rejects.toThrow('so messaging.addMessage did nothing');
      await expect(removed.instance.messaging.send('Too late')).rejects.toThrow(
        'so messaging.send did nothing'
      );
      await expect(
        removed.instance.changeView(ViewType.LAUNCHER)
      ).rejects.toThrow('so changeView did nothing');
    });
    expect(messageIDs(next.instance)).toEqual([]);
    expect(backend.texts()).toEqual([]);
  });

  it('logs once for each other member it calls, and does nothing', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend, {
      releaseGraceMs: 0,
    });
    await removePastWindow(removed.unmount);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    logged.mockClear();
    const heard = vi.fn();

    for (let i = 0; i < 2; i += 1) {
      expect(() =>
        removed.instance.updateIsChatLoadingCounter('increase')
      ).not.toThrow();
      expect(
        removed.instance.on({ type: BusEventType.RECEIVE, handler: heard })
      ).toBe(removed.instance);
      expect(() => removed.instance.state.subscribe(heard)()).not.toThrow();
    }

    expect(removed.instance.requestFocus()).toBe(false);
    const panel = removed.instance.customPanels.getPanel();
    await act(async () => {
      await expect(panel.open()).rejects.toThrow(
        'so customPanels.getPanel().open did nothing'
      );
    });

    const logs = logged.mock.calls.map((args) => args.join(' '));
    for (const member of [
      'updateIsChatLoadingCounter',
      'on',
      'state.subscribe',
      'requestFocus',
    ]) {
      expect(
        logs.filter((log) => log.includes(`so ${member} did nothing`))
      ).toHaveLength(1);
    }
    expect(
      logs.filter((log) =>
        log.includes('so what customPanels.getPanel returns does nothing')
      )
    ).toHaveLength(1);
    expect(logs).toHaveLength(5);
    const next = await mount(host, namespace, backend);
    await act(() =>
      next.instance.messaging.addMessage(textResponse('Now', 'now'))
    );
    expect(heard).not.toHaveBeenCalled();
  });

  it('keeps cleanup and reads quiet', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend, {
      releaseGraceMs: 0,
    });
    await act(() =>
      removed.instance.messaging.addMessage(textResponse('Kept', 'kept'))
    );
    const stopListening = removed.instance.state.subscribe(() => {});
    await removePastWindow(removed.unmount);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    logged.mockClear();

    expect(
      removed.instance.off({ type: BusEventType.RECEIVE, handler: () => {} })
    ).toBe(removed.instance);
    expect(messageIDs(removed.instance)).toEqual(['kept']);
    expect(() => stopListening()).not.toThrow();
    expect(logged).not.toHaveBeenCalled();
  });

  it('retires the instance its callbacks received', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const removed = await mount(host, namespace, backend, {
      releaseGraceMs: 0,
    });
    await act(() => removed.instance.messaging.send('Hello'));
    const handed = backend.requests[0].instance;
    await removePastWindow(removed.unmount);

    await act(async () => {
      await expect(
        handed.messaging.addMessage(textResponse('Late reply', 'late'))
      ).rejects.toThrow('so messaging.addMessage did nothing');
    });
  });

  it('retires the instance as soon as a destroy starts, even in an end-of-chat handler', async () => {
    const namespace = freshNamespace();
    const backend = fakeBackend({ autoResolve: true });
    const desk = fakeDesk();
    const removed = await mount(
      host,
      namespace,
      backend,
      { onUnmount: 'destroy' },
      {
        serviceDeskFactory: desk.factory,
        serviceDesk: { skipConnectHumanAgentCard: true },
      }
    );
    await addConnect(removed.instance);
    await waitFor(() => expect(desk.desk.startChat).toHaveBeenCalledTimes(1));
    await act(() => desk.callback().agentJoined(DANA));
    const inHandler: Promise<string>[] = [];
    removed.instance.on({
      type: BusEventType.HUMAN_AGENT_END_CHAT,
      handler: () => {
        inHandler.push(
          removed.instance.messaging.send('Goodbye').then(
            () => 'resolved',
            (error: Error) => error.message
          )
        );
      },
    });

    await remove(removed);
    await waitFor(() => expect(inHandler).toHaveLength(1));
    expect(await inHandler[0]).toContain('so messaging.send did nothing');
    await expect(removed.instance.messaging.send('After')).rejects.toThrow(
      'so messaging.send did nothing'
    );
  });
});
