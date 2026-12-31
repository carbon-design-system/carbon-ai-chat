/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  createChatSDK,
  type ChatSDKConfig,
  type ChatSDKHandle,
} from '../index';
import type { HistoryItem } from '../../types/messaging/History';
import { bounded, deferred, nextTurn } from './helpers/lifecycleControl';

const handles: ChatSDKHandle[] = [];
let namespaceSequence = 0;

afterEach(() => {
  handles.splice(0).forEach((handle) => handle.destroy());
});

/**
 * A chat whose host records each call: `load` for `customLoadHistory`,
 * `welcome` for the welcome request, and `send:<text>` for a message.
 */
function recordingConfig(
  loadHistory: () => Promise<HistoryItem[]> = async () => [],
  messaging: NonNullable<ChatSDKConfig['messaging']> = {}
) {
  const calls: string[] = [];
  const config: ChatSDKConfig = {
    namespace: `history-load-${++namespaceSequence}`,
    messaging: {
      deferHistoryLoad: true,
      customLoadHistory: async () => {
        calls.push('load');
        return loadHistory();
      },
      customSendMessage: async (request) => {
        calls.push(
          request.history?.is_welcome_request
            ? 'welcome'
            : `send:${request.input.text}`
        );
      },
      ...messaging,
    },
    onError: () => undefined,
  };
  return { calls, config };
}

async function create(config: ChatSDKConfig) {
  const handle = await createChatSDK(config);
  handles.push(handle);
  return handle;
}

describe('a deferred history load', () => {
  it('starts the chat without loading history or the welcome', async () => {
    const { calls, config } = recordingConfig();
    const handle = await create(config);
    await nextTurn();

    expect(calls).toEqual([]);
    expect(handle.state.get().isHistoryLoaded).toBe(false);
    expect(handle.state.get().status).toBe('ready');
  });

  it('loads once on request, and a second call loads nothing', async () => {
    const history = deferred<HistoryItem[]>();
    const { calls, config } = recordingConfig(() => history.promise);
    const handle = await create(config);
    const loaded: boolean[] = [];
    handle.state.select(
      (state) => state.isHistoryLoaded,
      (value) => loaded.push(value)
    );

    let firstDone = false;
    const first = handle.messaging.loadHistory().then(() => {
      firstDone = true;
    });
    const during = handle.messaging.loadHistory();
    await nextTurn();
    expect(calls).toEqual(['load']);
    expect(firstDone).toBe(false);

    history.resolve([]);
    await bounded(Promise.all([first, during]), 'Both loads');
    expect(handle.state.get().isHistoryLoaded).toBe(true);
    expect(calls).toEqual(['load', 'welcome']);

    await bounded(handle.messaging.loadHistory(), 'A later load');
    expect(calls).toEqual(['load', 'welcome']);
    expect(loaded).toEqual([true]);
  });

  it('counts a failed load as finished: rejects the calls it ran for, then resolves', async () => {
    const failure = new Error('History is down');
    const history = deferred<HistoryItem[]>();
    const { calls, config } = recordingConfig(() => history.promise);
    const handle = await create(config);

    const first = handle.messaging.loadHistory();
    const during = handle.messaging.loadHistory();
    void first.catch((): void => undefined);
    void during.catch((): void => undefined);
    await nextTurn();
    history.reject(failure);

    await expect(bounded(first, 'Starting load')).rejects.toBe(failure);
    await expect(bounded(during, 'Joined load')).rejects.toBe(failure);
    expect(handle.state.get().isHistoryLoaded).toBe(true);
    expect(handle.state.get().status).toBe('error');

    await expect(
      bounded(handle.messaging.loadHistory(), 'Load after failure')
    ).resolves.toBeUndefined();
    expect(calls).toEqual(['load']);
  });

  it('rejects when the conversation restarts during its load', async () => {
    const history = deferred<HistoryItem[]>();
    const { calls, config } = recordingConfig(() => history.promise);
    const handle = await create(config);

    const loading = handle.messaging.loadHistory();
    void loading.catch((): void => undefined);
    await nextTurn();
    const restarting = handle.messaging.restartConversation();
    await nextTurn();
    history.resolve([]);

    await expect(bounded(loading, 'Load')).rejects.toThrow(/restarted/);
    await bounded(restarting, 'Restart');
    expect(calls).toEqual(['load', 'welcome']);
    expect(handle.state.get().isHistoryLoaded).toBe(true);
  });

  it('rejects and loads nothing once the chat is destroyed', async () => {
    const { calls, config } = recordingConfig();
    const handle = await create(config);
    handle.destroy();

    await expect(
      bounded(handle.messaging.loadHistory(), 'Load after destroy')
    ).rejects.toThrow();
    await nextTurn();
    expect(calls).toEqual([]);
  });

  it('loads history before the first send, which takes the welcome’s place', async () => {
    const { calls, config } = recordingConfig();
    const handle = await create(config);

    await bounded(handle.messaging.send('hello'), 'Send');
    expect(calls).toEqual(['load', 'send:hello']);
    expect(handle.state.get().isHistoryLoaded).toBe(true);

    await bounded(handle.messaging.restartConversation(), 'Restart');
    expect(calls).toEqual(['load', 'send:hello', 'welcome']);
  });

  it('loads nothing on a restart before the request, then history and the welcome on it', async () => {
    const { calls, config } = recordingConfig();
    const handle = await create(config);

    await bounded(handle.messaging.restartConversation(), 'Restart');
    await nextTurn();
    expect(calls).toEqual([]);
    expect(handle.state.get().isHistoryLoaded).toBe(false);

    await bounded(handle.messaging.loadHistory(), 'Load');
    expect(calls).toEqual(['load', 'welcome']);
  });
});

describe('a create that adopts a deferred chat', () => {
  it('loads it before resolving when its own config doesn’t defer', async () => {
    const { calls, config } = recordingConfig(async () => [], {
      deferHistoryLoad: true,
    });
    const first = await create({
      ...config,
      lifecycle: { releaseGraceMs: 5000 },
    });
    first.release();

    const adopted = await create({
      ...config,
      messaging: { ...config.messaging, deferHistoryLoad: false },
    });
    expect(calls).toEqual(['load', 'welcome']);
    expect(adopted.state.get().isHistoryLoaded).toBe(true);
  });

  it('leaves it waiting when its own config defers too', async () => {
    const { calls, config } = recordingConfig();
    const first = await create({
      ...config,
      lifecycle: { releaseGraceMs: 5000 },
    });
    first.release();

    const adopted = await create(config);
    await nextTurn();
    expect(calls).toEqual([]);
    expect(adopted.state.get().isHistoryLoaded).toBe(false);

    await bounded(adopted.messaging.loadHistory(), 'Load');
    expect(calls).toEqual(['load', 'welcome']);
  });
});
