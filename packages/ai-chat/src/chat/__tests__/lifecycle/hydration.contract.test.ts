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
  HistoryItem,
  PublicConfigMessaging,
  ViewType,
} from '../../../aiChatEntry';
import {
  WELCOME,
  changeView,
  contractChat,
  contractSetup,
  countHistoryLoads,
  deferred,
  fakeBackend,
  pause,
  sendSources,
} from '../helpers/contract';

/**
 * Mounts a closed chat that counts history loads. The backend answers each
 * request at once unless `autoResolve` is false.
 */
async function closedChat(
  { autoResolve = true }: { autoResolve?: boolean } = {},
  messaging: Partial<PublicConfigMessaging> = {}
) {
  const backend = fakeBackend({ autoResolve });
  const ready = countHistoryLoads();
  const { instance } = await contractChat({
    onBeforeRender: ready.onBeforeRender,
    messaging: { customSendMessage: backend.customSendMessage, ...messaging },
  });
  const sources = () => sendSources(backend);
  return { instance, backend, ready, sources };
}

// @covers state.isHistoryLoaded config.messaging.customSendMessage instance.changeView
// @covers instance.messaging.loadHistory config.messaging.customLoadHistory
describe('hydration on first open', () => {
  contractSetup();

  it('loads history once and sends no welcome on a reopen', async () => {
    const { instance, ready, sources } = await closedChat();
    expect(instance.state.get().isHistoryLoaded).toBe(false);
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(ready.count()).toBe(1));
    expect(sources()).toEqual([WELCOME]);

    // Both the hydrated view and the settled hydration promise guard a reopen.
    // Removing either guard alone leaves the same public behavior.
    await changeView(instance, ViewType.LAUNCHER);
    await changeView(instance, ViewType.MAIN_WINDOW);
    await pause();
    expect(ready.count()).toBe(1);
    expect(sources()).toEqual([WELCOME]);
  });

  it('reports history loaded only once customLoadHistory resolves', async () => {
    const history = deferred<HistoryItem[]>();
    const { instance, ready } = await closedChat(
      {},
      { customLoadHistory: () => history.promise }
    );
    await changeView(instance, ViewType.MAIN_WINDOW);
    await pause();
    expect(instance.state.get().isHistoryLoaded).toBe(false);
    expect(ready.count()).toBe(0);

    await act(async () => history.resolve([]));
    await waitFor(() => expect(ready.count()).toBe(1));
    expect(instance.state.get().isHistoryLoaded).toBe(true);
  });

  it('loads history before the first open only when the host asks', async () => {
    let loads = 0;
    const { instance, sources } = await closedChat(
      {},
      {
        customLoadHistory: async (): Promise<HistoryItem[]> => {
          loads += 1;
          return [];
        },
      }
    );
    await pause();
    expect(loads).toBe(0);

    await act(() => instance.messaging.loadHistory());
    expect(loads).toBe(1);
    expect(sources()).toEqual([WELCOME]);
    expect(instance.state.get().isHistoryLoaded).toBe(true);
    expect(instance.state.get().viewState.mainWindow).toBe(false);

    await changeView(instance, ViewType.MAIN_WINDOW);
    await pause();
    expect(loads).toBe(1);
    expect(sources()).toEqual([WELCOME]);
  });
});

// @covers instance.messaging instance.messaging.restartConversation
// @covers instance.messaging.clearConversation state.isHistoryLoaded
// @covers config.messaging.customLoadHistory state.status
describe('restart and clear on a mounted chat', () => {
  contractSetup();

  it('reports history loaded again after a restart’s new welcome settles', async () => {
    const { instance, backend, ready } = await closedChat({
      autoResolve: false,
    });
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    await act(async () => (await backend.next()).resolve());
    await waitFor(() => expect(ready.count()).toBe(1));

    let restart: Promise<void>;
    await act(async () => {
      restart = instance.messaging.restartConversation();
    });
    await waitFor(() => expect(backend.requests).toHaveLength(2));
    const welcome = await backend.next();
    expect(ready.count()).toBe(1);
    expect(instance.state.get().isHistoryLoaded).toBe(false);
    await act(async () => {
      welcome.resolve();
      await restart;
    });
    await waitFor(() => expect(ready.count()).toBe(2));
  });

  it('leaves the welcome to the next open after a restart while closed', async () => {
    const { instance, ready, sources } = await closedChat();
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(ready.count()).toBe(1));
    await changeView(instance, ViewType.LAUNCHER);

    await act(() => instance.messaging.restartConversation());
    await pause();
    expect(sources()).toEqual([WELCOME]);
    expect(ready.count()).toBe(1);
    expect(instance.state.get().isHistoryLoaded).toBe(false);

    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(ready.count()).toBe(2));
    expect(instance.state.get().isHistoryLoaded).toBe(true);
    expect(sources()).toEqual([WELCOME, WELCOME]);
  });

  it('still hydrates on the first open after a restart before it', async () => {
    const { instance, ready, sources } = await closedChat();
    await act(() => instance.messaging.restartConversation());

    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(ready.count()).toBe(1));
    expect(sources()).toEqual([WELCOME]);
  });

  it('hydrates on the first open after a clear before it', async () => {
    let loads = 0;
    const { instance, ready, sources } = await closedChat(
      {},
      {
        customLoadHistory: async (): Promise<HistoryItem[]> => {
          loads += 1;
          return [];
        },
      }
    );
    await act(() => instance.messaging.clearConversation());
    expect(instance.state.get().isHistoryLoaded).toBe(false);
    await changeView(instance, ViewType.MAIN_WINDOW);
    await waitFor(() => expect(ready.count()).toBe(1));
    expect(loads).toBe(1);
    expect(sources()).toEqual([WELCOME]);
    expect(instance.getState().status).toBe('ready');

    // A clear loads nothing, and a loaded chat reads loaded again once it ends.
    await act(() => instance.messaging.clearConversation());
    await pause();
    expect(loads).toBe(1);
    expect(sources()).toEqual([WELCOME]);
    expect(instance.state.get().isHistoryLoaded).toBe(true);
  });

  it('loads history once for a send before the first open, after a clear', async () => {
    let loads = 0;
    const { instance, backend, ready } = await closedChat(
      {},
      {
        customLoadHistory: async (): Promise<HistoryItem[]> => {
          loads += 1;
          return [];
        },
      }
    );
    await act(() => instance.messaging.clearConversation());
    await act(() => instance.send('hello'));
    await waitFor(() => expect(ready.count()).toBe(1));
    expect(loads).toBe(1);
    expect(backend.texts()).toContain('hello');

    await changeView(instance, ViewType.MAIN_WINDOW);
    await pause();
    expect(loads).toBe(1);
    expect(ready.count()).toBe(1);
  });
});
