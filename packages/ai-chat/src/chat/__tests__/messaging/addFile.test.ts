/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * `instance.messaging.addFile()` and `removeFile()`, with `state.pendingUploads` and root
 * `state.hasInFlightUploads`, and `messaging.send()`'s upload rules.
 */

import { waitFor } from '@testing-library/react';

import actions from '../../../sdk/store/actions.js';
import { resolvablePromise } from '../../../sdk/utils/resolvablePromise.js';
import type { PublicConfig } from '../../../types/config/PublicConfig.js';
import type { UploadConfig } from '../../../types/config/UploadConfig.js';
import type { ChatInstance } from '../../../types/instance/ChatInstance.js';
import { ViewType } from '../../../types/instance/apiTypes.js';
import type {
  MessageRequest,
  StructuredData,
} from '../../../types/messaging/Messages.js';
import {
  createBaseConfig,
  bootChat,
  shutdownBootedChats,
  setupAfterEach,
  setupBeforeEach,
} from '../helpers/chat.js';

/** An `onFileUpload` whose uploads each wait for the test to settle them. */
function uploader() {
  const calls: {
    file: File;
    signal: AbortSignal;
    done: ReturnType<typeof resolvablePromise<StructuredData>>;
  }[] = [];
  const onFileUpload = vi.fn((file: File, signal: AbortSignal) => {
    const done = resolvablePromise<StructuredData>();
    calls.push({ file, signal, done });
    return done;
  });
  return { calls, onFileUpload };
}

const file = (name: string, size = 3, type = 'text/plain') =>
  new File(['x'.repeat(size)], name, { type });

const dataFor = (name: string): StructuredData => ({
  fields: [{ id: name, type: 'text', value: name } as any],
});

async function chatWith(
  upload: UploadConfig,
  sent: MessageRequest[] = [],
  extra: Partial<PublicConfig> = {}
) {
  const { instance } = await bootChat(
    {
      ...createBaseConfig(),
      ...extra,
      upload,
      messaging: {
        skipWelcome: true,
        customSendMessage: async (request: MessageRequest) => {
          sent.push(request);
        },
      },
    },
    { attach: true }
  );
  await instance.changeView(ViewType.MAIN_WINDOW);
  await waitFor(() => expect(instance.state.get().status).toBe('ready'));
  return instance;
}

const uploads = (instance: ChatInstance) => instance.state.get().pendingUploads;

describe('messaging.addFile and removeFile', () => {
  beforeEach(() => {
    setupBeforeEach();
    sessionStorage.clear();
    localStorage.clear();
  });
  afterEach(async () => {
    await shutdownBootedChats();
    setupAfterEach();
  });

  it('resolves with the ID once the upload starts, before it finishes, and needs no isOn', async () => {
    const host = uploader();
    const instance = await chatWith({ onFileUpload: host.onFileUpload });

    const { id } = await instance.messaging.addFile(file('a.txt'));

    expect(host.onFileUpload).toHaveBeenCalledTimes(1);
    expect(uploads(instance)).toEqual([
      expect.objectContaining({ id, status: 'uploading' }),
    ]);
    expect(uploads(instance)[0].file).toBe(host.calls[0].file);
    expect(instance.state.get().hasInFlightUploads).toBe(true);
    // The deprecated field reads the same value.
    expect(instance.state.get().input.hasInFlightUploads).toBe(true);
  });

  it.each([
    [
      'a type accept does not allow',
      { accept: 'image/*' },
      file('a.txt'),
      "isn't a type upload.accept allows",
    ],
    [
      'a file over maxFileSizeBytes',
      { maxFileSizeBytes: 2 },
      file('a.txt', 3),
      'is larger than upload.maxFileSizeBytes (2 bytes)',
    ],
  ])(
    'rejects %s before calling onFileUpload',
    async (_, limits, candidate, reason) => {
      const host = uploader();
      const instance = await chatWith({
        ...limits,
        onFileUpload: host.onFileUpload,
      });

      await expect(instance.messaging.addFile(candidate)).rejects.toThrow(
        reason
      );
      expect(host.onFileUpload).not.toHaveBeenCalled();
      expect(uploads(instance)).toEqual([]);
    }
  );

  it('rejects a file past maxFiles', async () => {
    const host = uploader();
    const instance = await chatWith({
      maxFiles: 1,
      onFileUpload: host.onFileUpload,
    });
    await instance.messaging.addFile(file('a.txt'));

    await expect(instance.messaging.addFile(file('b.txt'))).rejects.toThrow(
      'would go past upload.maxFiles (1)'
    );
    expect(host.onFileUpload).toHaveBeenCalledTimes(1);
  });

  it('rejects when there is no onFileUpload', async () => {
    const instance = await chatWith({ isOn: true });

    await expect(instance.messaging.addFile(file('a.txt'))).rejects.toThrow(
      "There's no upload.onFileUpload in the config"
    );
  });

  it('lists files in added order with their status, data, and error', async () => {
    const host = uploader();
    const instance = await chatWith({ onFileUpload: host.onFileUpload });
    const a = await instance.messaging.addFile(file('a.txt'));
    const b = await instance.messaging.addFile(file('b.txt'));
    const c = await instance.messaging.addFile(file('c.txt'));

    host.calls[1].done.doResolve(dataFor('b'));
    await waitFor(() => expect(uploads(instance)[1].status).toBe('complete'));
    // Another file still runs.
    expect(instance.state.get().hasInFlightUploads).toBe(true);
    host.calls[2].done.doReject(new Error('The file is corrupt.'));
    await waitFor(() => expect(uploads(instance)[2].status).toBe('error'));
    host.calls[0].done.doResolve(dataFor('a'));
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );

    expect(uploads(instance).map(({ id }) => id)).toEqual([a.id, b.id, c.id]);
    expect(uploads(instance)[1]).toMatchObject({
      status: 'complete',
      contributedData: dataFor('b'),
    });
    expect(uploads(instance)[2]).toMatchObject({
      status: 'error',
      errorMessage: 'The file is corrupt.',
    });
    expect(Object.isFrozen(uploads(instance))).toBe(true);
    expect(Object.isFrozen(uploads(instance)[0])).toBe(true);
    // The host's File isn't frozen.
    expect(Object.isFrozen(uploads(instance)[0].file)).toBe(false);
  });

  it('aborts a running upload, drops a finished one, and ignores an unknown ID', async () => {
    const host = uploader();
    const instance = await chatWith({ onFileUpload: host.onFileUpload });
    const running = await instance.messaging.addFile(file('a.txt'));
    const finished = await instance.messaging.addFile(file('b.txt'));
    host.calls[1].done.doResolve(dataFor('b'));
    await waitFor(() => expect(uploads(instance)[1].status).toBe('complete'));

    instance.messaging.removeFile(running.id);
    expect(host.calls[0].signal.aborted).toBe(true);
    expect(uploads(instance).map(({ id }) => id)).toEqual([finished.id]);

    instance.messaging.removeFile(finished.id);
    expect(uploads(instance)).toEqual([]);

    const before = instance.state.get();
    instance.messaging.removeFile('no-such-file');
    expect(instance.state.get()).toBe(before);
  });

  it('rejects a send while an upload runs, then carries the finished files and empties the list', async () => {
    const host = uploader();
    const sent: MessageRequest[] = [];
    const instance = await chatWith({ onFileUpload: host.onFileUpload }, sent);
    await instance.messaging.addFile(file('a.txt'));

    await expect(instance.messaging.send('Hello')).rejects.toThrow(
      'Cannot send while a file upload is in progress'
    );
    expect(sent).toEqual([]);

    host.calls[0].done.doResolve(dataFor('a'));
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );
    await instance.messaging.send('Hello');

    expect(sent).toHaveLength(1);
    expect(sent[0].input.structured_data).toEqual(dataFor('a'));
    expect(uploads(instance)).toEqual([]);
  });

  it('keeps an unchanged entry and the list object while nothing about them changes', async () => {
    const host = uploader();
    const instance = await chatWith({ onFileUpload: host.onFileUpload });
    await instance.messaging.addFile(file('a.txt'));
    await instance.messaging.addFile(file('b.txt'));
    const [first] = uploads(instance);
    const list = uploads(instance);

    instance.input.updateRawValue(() => 'typing');
    expect(uploads(instance)).toBe(list);

    host.calls[1].done.doResolve(dataFor('b'));
    await waitFor(() => expect(uploads(instance)[1].status).toBe('complete'));
    expect(uploads(instance)[0]).toBe(first);
  });

  it('reports the active input only, so an assistant upload leaves public state while an agent is connected', async () => {
    const host = uploader();
    const instance = await chatWith({ onFileUpload: host.onFileUpload });
    await instance.messaging.addFile(file('a.txt'));
    expect(instance.state.get().hasInFlightUploads).toBe(true);
    const { store } = instance.serviceManager;
    const setConnected = (isConnected: boolean) =>
      store.dispatch(
        actions.changeState({
          persistedToBrowserStorage: { humanAgentState: { isConnected } },
        } as Parameters<typeof actions.changeState>[0])
      );

    setConnected(true);
    // The next message goes to the agent, and the assistant upload isn't part of it.
    expect(uploads(instance)).toEqual([]);
    expect(instance.state.get().hasInFlightUploads).toBe(false);

    setConnected(false);
    expect(uploads(instance).map((upload) => upload.status)).toEqual([
      'uploading',
    ]);
    expect(instance.state.get().hasInFlightUploads).toBe(true);
    host.calls[0].done.doResolve(dataFor('a'));
  });

  it('marks a file failed when onFileUpload throws at once', async () => {
    const instance = await chatWith({
      onFileUpload: () => {
        throw new Error('No uploads today.');
      },
    });

    await instance.messaging.addFile(file('a.txt'));

    await waitFor(() =>
      expect(uploads(instance)[0]).toMatchObject({
        status: 'error',
        errorMessage: 'No uploads today.',
      })
    );
  });
});
