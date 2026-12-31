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
  ChatUIInstance,
  MessageRequest,
  StructuredData,
  ChatUIUploadConfig,
} from '../../../aiChatEntry';
import {
  Deferred,
  contractChat,
  contractSetup,
  deferred,
} from '../helpers/contract';

/** An `onFileUpload` whose uploads each wait for the test to settle them. */
function uploader() {
  const calls: {
    file: File;
    signal: AbortSignal;
    done: Deferred<StructuredData>;
  }[] = [];
  const onFileUpload = vi.fn((file: File, signal: AbortSignal) => {
    const done = deferred<StructuredData>();
    calls.push({ file, signal, done });
    return done.promise;
  });
  return { calls, onFileUpload };
}

const textFile = (name: string) =>
  new File(['xyz'], name, { type: 'text/plain' });

const dataFor = (name: string): StructuredData =>
  ({ fields: [{ id: name, type: 'text', value: name }] }) as StructuredData;

/** A closed chat with these upload settings, recording each request it sends. */
async function uploadChat(upload: ChatUIUploadConfig) {
  const sent: MessageRequest[] = [];
  const { instance } = await contractChat({
    upload,
    messaging: {
      skipWelcome: true,
      customSendMessage: async (request) => {
        sent.push(request);
      },
    },
  });
  return { instance, sent };
}

const uploads = (instance: ChatUIInstance) =>
  instance.state.get().pendingUploads;

/** Calls `addFile` inside `act`. */
async function add(instance: ChatUIInstance, file: File) {
  let added: { id: string };
  await act(async () => {
    added = await instance.messaging.addFile(file);
  });
  return added;
}

// @covers instance.messaging.addFile state.pendingUploads state.hasInFlightUploads
// @covers config.upload.onFileUpload config.upload.maxFiles
describe('messaging.addFile', () => {
  contractSetup();

  it('resolves with the ID once the upload starts, before it finishes, with upload.isOn left out', async () => {
    const host = uploader();
    const { instance } = await uploadChat({ onFileUpload: host.onFileUpload });
    const file = textFile('a.txt');

    const { id } = await add(instance, file);

    expect(host.onFileUpload).toHaveBeenCalledTimes(1);
    expect(host.calls[0].file).toBe(file);
    expect(uploads(instance)).toEqual([
      expect.objectContaining({ id, file, status: 'uploading' }),
    ]);
    expect(instance.state.get().hasInFlightUploads).toBe(true);
  });

  it('lists files in added order with their status, data and error', async () => {
    const host = uploader();
    const { instance } = await uploadChat({ onFileUpload: host.onFileUpload });
    const a = await add(instance, textFile('a.txt'));
    const b = await add(instance, textFile('b.txt'));

    await act(async () => {
      host.calls[0].done.resolve(dataFor('a'));
    });
    await waitFor(() => expect(uploads(instance)[0].status).toBe('complete'));
    expect(instance.state.get().hasInFlightUploads).toBe(true);
    await act(async () => {
      host.calls[1].done.reject(new Error('Contract corrupt file'));
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );

    expect(uploads(instance).map(({ id }) => id)).toEqual([a.id, b.id]);
    expect(uploads(instance)[0]).toEqual(
      expect.objectContaining({
        status: 'complete',
        contributedData: dataFor('a'),
      })
    );
    expect(uploads(instance)[1]).toEqual(
      expect.objectContaining({
        status: 'error',
        errorMessage: 'Contract corrupt file',
      })
    );
  });

  it('rejects with no onFileUpload', async () => {
    const { instance } = await uploadChat({ isOn: true });
    await act(async () => {
      await expect(
        instance.messaging.addFile(textFile('a.txt'))
      ).rejects.toThrow();
    });
    expect(uploads(instance)).toEqual([]);
  });

  it('rejects a file past maxFiles without calling onFileUpload', async () => {
    const host = uploader();
    const { instance } = await uploadChat({
      maxFiles: 1,
      onFileUpload: host.onFileUpload,
    });
    await add(instance, textFile('a.txt'));
    await act(async () => {
      await expect(
        instance.messaging.addFile(textFile('b.txt'))
      ).rejects.toThrow();
    });
    expect(host.onFileUpload).toHaveBeenCalledTimes(1);
    expect(uploads(instance)).toHaveLength(1);
  });

  // @covers instance.messaging.send
  it('carries the finished files with the next send, then empties the list', async () => {
    const host = uploader();
    const { instance, sent } = await uploadChat({
      onFileUpload: host.onFileUpload,
    });
    await add(instance, textFile('a.txt'));
    await act(async () => {
      host.calls[0].done.resolve(dataFor('a'));
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );

    await act(() => instance.messaging.send('with a file'));

    expect(sent).toHaveLength(1);
    expect(sent[0].input.structured_data).toEqual(dataFor('a'));
    expect(uploads(instance)).toEqual([]);
  });
});

// @covers instance.messaging.removeFile instance.messaging.addFile state.pendingUploads
// @covers state.hasInFlightUploads config.upload.onFileUpload
describe('messaging.removeFile', () => {
  contractSetup();

  it('aborts a running upload, drops a finished one, and ignores an unknown ID', async () => {
    const host = uploader();
    const { instance } = await uploadChat({ onFileUpload: host.onFileUpload });
    const running = await add(instance, textFile('a.txt'));
    const finished = await add(instance, textFile('b.txt'));
    await act(async () => {
      host.calls[1].done.resolve(dataFor('b'));
    });
    await waitFor(() => expect(uploads(instance)[1].status).toBe('complete'));

    await act(async () => {
      instance.messaging.removeFile(running.id);
    });
    expect(host.calls[0].signal.aborted).toBe(true);
    expect(uploads(instance).map(({ id }) => id)).toEqual([finished.id]);
    expect(instance.state.get().hasInFlightUploads).toBe(false);

    await act(async () => {
      instance.messaging.removeFile(finished.id);
    });
    expect(uploads(instance)).toEqual([]);

    const before = instance.state.get();
    await act(async () => {
      instance.messaging.removeFile('no-such-file');
    });
    expect(instance.state.get()).toBe(before);
  });
});
