// @vitest-environment jsdom
// happy-dom 21 does not retarget event.target out of shadow roots, which the chat's React handlers need.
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
  ButtonItemType,
  MessageResponseTypes,
  PageObjectId,
  ViewType,
  type BusEventPreSend,
  type ChatInstance,
  type HistoryItem,
  type StructuredData,
} from '../../../aiChatEntry';
import {
  byRole,
  changeView,
  click,
  contractChat,
  contractSetup,
  deferred,
  fakeBackend,
  focusIsInInput,
  getByTestId,
  inputField,
  isDisabled,
  mainPanelText,
  pause,
  recordEvents,
  responseOf,
  sendSources,
  shownText,
  typeText,
  WELCOME,
} from '../helpers/contract';

/**
 * Waits a moment of real time. Handlers use it in place of `pause`, which
 * wraps `act` and would nest it inside the call that fired the handler.
 */
function handlerDelay(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

const SENDING = 'Owned sending notice';

/** Longer than the shared announcer's delay before it writes a live region. */
const DELIVERY_WINDOW = 300;

const RATING: StructuredData = { fields: [{ id: 'rating', value: 4 }] };

/** Every polite or assertive live region in the document, through open shadow roots. */
function liveRegions(root: ParentNode = document): HTMLElement[] {
  const found: HTMLElement[] = [];
  for (const element of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
    const live = element.getAttribute('aria-live');
    if (live === 'polite' || live === 'assertive') {
      found.push(element);
    }
    if (element.shadowRoot) {
      found.push(...liveRegions(element.shadowRoot));
    }
  }
  return found;
}

/** Counts each time a live region shows `text`, from now until `stop`. */
function countDeliveries(text: string) {
  let count = 0;
  const observers = liveRegions().map((region) => {
    const observer = new MutationObserver(() => {
      if (region.textContent?.includes(text)) {
        count += 1;
      }
    });
    observer.observe(region, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    return observer;
  });
  return {
    count: () => count,
    stop: () => observers.forEach((observer) => observer.disconnect()),
  };
}

/** Cancels each send whose text is `text`, after an await. */
function cancelSendsOf(instance: ChatInstance, text: string) {
  instance.on({
    type: BusEventType.PRE_SEND,
    handler: async (event: BusEventPreSend) => {
      if (event.data.input.text === text) {
        await handlerDelay();
        event.cancel = true;
      }
    },
  });
}

describe('a send that pre:send cancels', () => {
  contractSetup();

  // @covers instance.messaging.send event.pre:send event.send
  // @covers config.homescreen state.homeScreenState state.input
  // @covers config.messaging.customSendMessage
  it('leaves no announcement, home screen change, or structured data change, and the next send makes each', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const mount = await contractChat({
      openChatByDefault: true,
      homescreen: { isOn: true, greeting: 'Owned home greeting' },
      strings: { input_sendingMessage: SENDING },
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const { instance } = mount;
    await waitFor(() => expect(instance.state.get().status).toBe('ready'));
    await waitFor(() =>
      expect(instance.state.get().homeScreenState.isHomeScreenOpen).toBe(true)
    );
    await act(async () => {
      instance.input.updateStructuredData(() => RATING);
    });
    await waitFor(() => expect(liveRegions().length).toBeGreaterThan(0));
    const sending = countDeliveries(SENDING);
    const events = recordEvents(instance, [BusEventType.SEND]);
    cancelSendsOf(instance, 'canceled');
    try {
      await act(() => instance.messaging.send('canceled'));
      await pause(DELIVERY_WINDOW);
      expect(sending.count()).toBe(0);
      expect(instance.state.get().homeScreenState.isHomeScreenOpen).toBe(true);
      expect(instance.state.get().input.structuredData).toEqual(RATING);
      expect(instance.state.get().messages).toEqual([]);
      expect(events.types()).toEqual([]);
      expect(backend.requests).toHaveLength(0);

      // The same send, accepted, makes each change the canceled one didn't.
      await act(() => instance.messaging.send('accepted'));
      await waitFor(() => expect(sending.count()).toBeGreaterThan(0));
      expect(instance.state.get().homeScreenState.isHomeScreenOpen).toBe(false);
      expect(instance.state.get().input.structuredData).toBeUndefined();
      expect(backend.requests[0].request.input.structured_data).toEqual(RATING);
    } finally {
      sending.stop();
      events.stop();
    }
  });

  // @covers event.pre:send response-type.button
  it('leaves a post-back button unchosen, and an accepted click marks it', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const gate = { cancel: true };
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: async (event: BusEventPreSend) => {
        await handlerDelay();
        event.cancel = gate.cancel;
      },
    });
    await act(() =>
      instance.messaging.addMessage(
        responseOf('choices', [
          {
            response_type: MessageResponseTypes.BUTTON,
            button_type: ButtonItemType.POST_BACK,
            label: 'Pick me',
            value: { input: { text: 'Pick me' } },
          },
        ])
      )
    );
    const button = await waitFor(() => byRole('button', 'Pick me'));
    expect(button).toHaveAttribute('aria-pressed', 'false');
    await click(button);
    await pause(DELIVERY_WINDOW);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(backend.requests).toHaveLength(0);

    gate.cancel = false;
    await click(button);
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
  });

  // @covers event.pre:send response-type.option
  it('leaves an option list unchosen, and the next pick marks it', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    cancelSendsOf(instance, 'yes');
    await act(() =>
      instance.messaging.addMessage(
        responseOf('choices', [
          {
            response_type: MessageResponseTypes.OPTION,
            title: 'Continue?',
            options: [
              { label: 'Yes', value: { input: { text: 'yes' } } },
              { label: 'No', value: { input: { text: 'no' } } },
            ],
          },
        ])
      )
    );
    const yes = await waitFor(() => byRole('button', 'Yes'));
    const no = byRole('button', 'No');
    await click(yes);
    await pause(DELIVERY_WINDOW);
    expect(yes.tabIndex).toBe(0);
    expect(no.tabIndex).toBe(0);
    expect(backend.requests).toHaveLength(0);
    expect(instance.state.get().messages.map(({ id }) => id)).toEqual([
      'choices',
    ]);

    // The pick the gate accepts is the one the list marks.
    await click(no);
    await waitFor(() => expect(backend.requests).toHaveLength(1));
    await waitFor(() => expect(no.tabIndex).toBe(-1));
  });

  // @covers event.pre:send instance.messaging.send
  it('from the input clears the typed text, keeps the attachment, and shows nothing', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const mount = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
      upload: { onFileUpload: async () => RATING },
    });
    const { instance } = mount;
    await waitFor(() => expect(instance.state.get().status).toBe('ready'));
    let attached: { id: string };
    await act(async () => {
      attached = await instance.messaging.addFile(
        new File(['owned'], 'kept.txt', { type: 'text/plain' })
      );
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );
    cancelSendsOf(instance, 'typed then canceled');
    await typeText('typed then canceled');
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await pause(DELIVERY_WINDOW);
    expect(inputField().value).toBe('');
    expect(instance.state.get().pendingUploads.map(({ id }) => id)).toEqual([
      attached.id,
    ]);
    expect(instance.state.get().messages).toEqual([]);
    expect(mainPanelText()).not.toContain('typed then canceled');
    expect(backend.requests).toHaveLength(0);
  });
});

// @covers event.pre:send
describe('a send from the input whose pre:send handler throws', () => {
  contractSetup();

  it('logs the error once', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    await waitFor(() => expect(instance.state.get().status).toBe('ready'));
    const failure = new Error('Owned input pre:send failure');
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: () => {
        throw failure;
      },
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await typeText('typed then failed');
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await pause(DELIVERY_WINDOW);
      const reports = log.mock.calls.filter((call) => call.includes(failure));
      expect(reports).toHaveLength(1);
      expect(reports[0][0]).toContain('"pre:send"');
      expect(backend.requests).toHaveLength(0);
    } finally {
      log.mockRestore();
    }
  });
});

// @covers event.pre:send state.input config.messaging.customSendMessage
describe('structured data while pre:send handlers run', () => {
  contractSetup();

  /** The data `upload.onFileUpload` gives for a file. */
  const dataOf = (name: string): StructuredData => ({
    fields: [{ id: 'file', value: name }],
  });

  async function heldChat() {
    const backend = fakeBackend({ autoResolve: true });
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
      upload: { onFileUpload: async ({ name }) => dataOf(name) },
    });
    await waitFor(() => expect(instance.state.get().status).toBe('ready'));
    const release = deferred();
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) =>
        event.data.input.text === 'first' ? release.promise : undefined,
    });
    await act(async () => {
      instance.input.updateStructuredData(() => RATING);
    });
    return { instance, backend, release };
  }

  it('goes out once, with the send that took it, when a second send starts meanwhile', async () => {
    const { instance, backend, release } = await heldChat();
    let first: Promise<void>;
    let second: Promise<void>;
    await act(async () => {
      first = instance.messaging.send('first');
      second = instance.messaging.send('second');
    });
    await act(async () => {
      release.resolve();
      await Promise.all([first, second]);
    });
    expect(backend.texts()).toEqual(['first', 'second']);
    expect(backend.requests[0].request.input.structured_data).toEqual(RATING);
    expect(backend.requests[1].request.input.structured_data).toBeUndefined();
    expect(instance.state.get().input.structuredData).toBeUndefined();
  });

  it('keeps data set meanwhile for the next message', async () => {
    const { instance, backend, release } = await heldChat();
    const later: StructuredData = { fields: [{ id: 'later', value: 1 }] };
    let first: Promise<void>;
    await act(async () => {
      first = instance.messaging.send('first');
    });
    await act(async () => {
      instance.input.updateStructuredData(() => later);
    });
    await act(async () => {
      release.resolve();
      await first;
    });
    expect(backend.requests[0].request.input.structured_data).toEqual(RATING);
    expect(instance.state.get().input.structuredData).toEqual(later);
  });

  it('clears only the data and file the send took when another file is added meanwhile', async () => {
    const { instance, backend, release } = await heldChat();
    const addFile = (name: string) =>
      act(async () => {
        await instance.messaging.addFile(new File(['owned'], name));
      });
    const uploadsDone = () =>
      waitFor(() =>
        expect(instance.state.get().hasInFlightUploads).toBe(false)
      );
    await addFile('taken.txt');
    await uploadsDone();
    let first: Promise<void>;
    await act(async () => {
      first = instance.messaging.send('first');
    });
    await addFile('later.txt');
    await uploadsDone();
    await act(async () => {
      release.resolve();
      await first;
    });
    expect(backend.requests[0].request.input.structured_data).toEqual({
      fields: [...RATING.fields, ...dataOf('taken.txt').fields],
    });
    // Only the later file is left, for the next message.
    expect(
      instance.state.get().pendingUploads.map(({ file }) => file.name)
    ).toEqual(['later.txt']);
    expect(instance.state.get().input.structuredData).toEqual(
      dataOf('later.txt')
    );
  });
});

// @covers event.pre:send state.input instance.messaging.send
describe('an upload that starts while pre:send handlers run', () => {
  contractSetup();

  it('rejects the send and keeps the attachment the send took', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const secondUpload = deferred<StructuredData>();
    let uploads = 0;
    const { instance } = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
      upload: {
        onFileUpload: () => {
          uploads += 1;
          return uploads === 1 ? Promise.resolve(RATING) : secondUpload.promise;
        },
      },
    });
    await waitFor(() => expect(instance.state.get().status).toBe('ready'));
    let attached: { id: string };
    await act(async () => {
      attached = await instance.messaging.addFile(
        new File(['owned'], 'first.txt', { type: 'text/plain' })
      );
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );
    const release = deferred();
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: () => release.promise,
    });
    let sent: Promise<void>;
    await act(async () => {
      sent = instance.messaging.send('with an upload in flight');
    });
    await act(async () => {
      void instance.messaging.addFile(
        new File(['late'], 'second.txt', { type: 'text/plain' })
      );
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(true)
    );
    let rejection: unknown;
    await act(async () => {
      release.resolve();
      rejection = await sent.catch((error: unknown) => error);
    });
    expect(rejection).toBeInstanceOf(Error);
    expect(instance.state.get().pendingUploads.map(({ id }) => id)).toContain(
      attached.id
    );
    expect(instance.state.get().messages).toEqual([]);
    expect(backend.requests).toHaveLength(0);
    await act(async () => {
      secondUpload.resolve(RATING);
    });
  });
});

// @covers state.input instance.messaging.send config.messaging.customLoadHistory
describe('input data while the first send waits for the history to load', () => {
  contractSetup();

  const FILE_DATA: StructuredData = {
    fields: [{ id: 'file', value: 'first' }],
  };
  const SECOND_FILE_DATA: StructuredData = {
    fields: [{ id: 'file', value: 'second' }],
  };

  async function heldHistoryChat(onFileUpload: () => Promise<StructuredData>) {
    const backend = fakeBackend({ autoResolve: true });
    const history = deferred<HistoryItem[]>();
    const customLoadHistory = vi.fn(() => history.promise);
    const { instance } = await contractChat({
      messaging: {
        customSendMessage: backend.customSendMessage,
        customLoadHistory,
      },
      upload: { onFileUpload },
    });
    let attached: { id: string };
    await act(async () => {
      instance.input.updateStructuredData(() => RATING);
      attached = await instance.messaging.addFile(
        new File(['owned'], 'first.txt', { type: 'text/plain' })
      );
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );
    return {
      instance,
      backend,
      history,
      customLoadHistory,
      attachedID: attached.id,
    };
  }

  it('keeps every part the send took when an upload starting meanwhile rejects it', async () => {
    const secondUpload = deferred<StructuredData>();
    let uploads = 0;
    const { instance, backend, history, customLoadHistory, attachedID } =
      await heldHistoryChat(() => {
        uploads += 1;
        return uploads === 1
          ? Promise.resolve(FILE_DATA)
          : secondUpload.promise;
      });
    let sent: Promise<void>;
    await act(async () => {
      sent = instance.messaging.send('first');
    });
    await waitFor(() => expect(customLoadHistory).toHaveBeenCalledTimes(1));
    await act(async () => {
      void instance.messaging.addFile(
        new File(['late'], 'second.txt', { type: 'text/plain' })
      );
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(true)
    );
    let rejection: unknown;
    await act(async () => {
      history.resolve([]);
      rejection = await sent.catch((error: unknown) => error);
    });
    expect(rejection).toBeInstanceOf(Error);
    expect(backend.requests).toHaveLength(0);
    const uploadIDs = instance.state.get().pendingUploads.map(({ id }) => id);
    expect(uploadIDs).toHaveLength(2);
    // The given-back file keeps its place ahead of the one added meanwhile.
    expect(uploadIDs[0]).toBe(attachedID);
    expect(instance.state.get().input.structuredData).toEqual({
      fields: [...RATING.fields, ...FILE_DATA.fields],
    });

    // The next send takes what the rejected one gave back.
    await act(async () => {
      secondUpload.resolve(SECOND_FILE_DATA);
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );
    await act(async () => {
      await instance.messaging.send('retry');
    });
    expect(backend.texts()).toEqual(['retry']);
    const fields = backend.requests[0].request.input.structured_data?.fields;
    expect(fields).toEqual([
      ...RATING.fields,
      ...FILE_DATA.fields,
      ...SECOND_FILE_DATA.fields,
    ]);
    expect(instance.state.get().pendingUploads).toEqual([]);
  });

  it('keeps data the host set meanwhile over the data it gives back', async () => {
    const secondUpload = deferred<StructuredData>();
    let uploads = 0;
    const { instance, history, customLoadHistory } = await heldHistoryChat(
      () => {
        uploads += 1;
        return uploads === 1
          ? Promise.resolve(FILE_DATA)
          : secondUpload.promise;
      }
    );
    const hostData: StructuredData = { fields: [{ id: 'host', value: 1 }] };
    let sent: Promise<void>;
    await act(async () => {
      sent = instance.messaging.send('first');
    });
    await waitFor(() => expect(customLoadHistory).toHaveBeenCalledTimes(1));
    await act(async () => {
      instance.input.updateStructuredData(() => hostData);
      void instance.messaging.addFile(
        new File(['late'], 'second.txt', { type: 'text/plain' })
      );
    });
    await act(async () => {
      history.resolve([]);
      await sent.catch((): undefined => undefined);
    });
    expect(instance.state.get().input.structuredData).toEqual({
      fields: [...hostData.fields, ...FILE_DATA.fields],
    });
    await act(async () => {
      secondUpload.resolve(SECOND_FILE_DATA);
    });
  });

  it('leaves a file another send holds out of a send made while pre:send handlers run', async () => {
    const { instance, backend, history } = await heldHistoryChat(() =>
      Promise.resolve(FILE_DATA)
    );
    const release = deferred();
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) =>
        event.data.input.text === 'first' ? release.promise : undefined,
    });
    await act(async () => {
      instance.input.updateStructuredData(() => undefined);
    });
    let first: Promise<void>;
    let second: Promise<void>;
    await act(async () => {
      first = instance.messaging.send('first');
      second = instance.messaging.send('second');
    });
    await act(async () => {
      release.resolve();
      history.resolve([]);
      await Promise.all([first, second]);
    });
    expect(backend.texts()).toEqual(['first', 'second']);
    expect(backend.requests[0].request.input.structured_data).toEqual(
      FILE_DATA
    );
    expect(backend.requests[1].request.input.structured_data).toBeUndefined();
  });

  it('goes out with the first send only, when a second send starts meanwhile', async () => {
    const { instance, backend, history, customLoadHistory } =
      await heldHistoryChat(() => Promise.resolve(FILE_DATA));
    let first: Promise<void>;
    await act(async () => {
      first = instance.messaging.send('first');
    });
    await waitFor(() => expect(customLoadHistory).toHaveBeenCalledTimes(1));
    let second: Promise<void>;
    await act(async () => {
      second = instance.messaging.send('second');
    });
    await act(async () => {
      history.resolve([]);
      await Promise.all([first, second]);
    });
    expect(backend.texts()).toEqual(['first', 'second']);
    expect(backend.requests[0].request.input.structured_data).toEqual({
      fields: [...RATING.fields, ...FILE_DATA.fields],
    });
    expect(backend.requests[1].request.input.structured_data).toBeUndefined();
    expect(instance.state.get().input.structuredData).toBeUndefined();
    expect(instance.state.get().pendingUploads).toEqual([]);
  });
});

// @covers config.upload state.pendingUploads instance.messaging.send
describe('files a late-rejected send gives back past upload.maxFiles', () => {
  contractSetup();

  const strings = {
    input_buttonLabel: 'Owned send',
    fileSharing_uploadErrorTitle: 'Owned file error',
    fileSharing_tooManyFiles: 'Owned limit of {maxFiles} file',
    fileSharing_removeButtonTitleWithName: 'Owned remove {filename}',
    fileSharing_ariaAnnounceFileRemoved: 'Owned file removed',
  };
  const LIMIT_ERROR = 'Owned limit of 1 file';
  const LIMIT_ANNOUNCEMENT = 'Owned file error. Owned limit of 1 file';
  const FIRST_DATA: StructuredData = {
    fields: [{ id: 'file', value: 'first' }],
  };
  const SECOND_DATA: StructuredData = {
    fields: [{ id: 'file', value: 'second' }],
  };

  /**
   * A chat with `upload.maxFiles` at 1 whose first send took one file and then rejected late: a second file
   * started uploading during the history load. The input ends up holding both files, past the limit.
   */
  async function overLimitChat({ isOn = true }: { isOn?: boolean } = {}) {
    const backend = fakeBackend({ autoResolve: true });
    const history = deferred<HistoryItem[]>();
    const customLoadHistory = vi.fn(() => history.promise);
    const secondUpload = deferred<StructuredData>();
    let uploads = 0;
    const mount = await contractChat({
      strings,
      messaging: {
        customSendMessage: backend.customSendMessage,
        customLoadHistory,
      },
      upload: {
        isOn,
        maxFiles: 1,
        onFileUpload: () => {
          uploads += 1;
          return uploads === 1
            ? Promise.resolve(FIRST_DATA)
            : secondUpload.promise;
        },
      },
    });
    const { instance } = mount;
    await act(async () => {
      await instance.messaging.addFile(
        new File(['owned'], 'first.txt', { type: 'text/plain' })
      );
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );
    let sent: Promise<void>;
    await act(async () => {
      sent = instance.messaging.send('first');
    });
    await waitFor(() => expect(customLoadHistory).toHaveBeenCalledTimes(1));
    await act(async () => {
      void instance.messaging.addFile(
        new File(['late'], 'second.txt', { type: 'text/plain' })
      );
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(true)
    );
    await act(async () => {
      history.resolve([]);
      await sent.catch((): undefined => undefined);
    });
    await act(async () => {
      secondUpload.resolve(SECOND_DATA);
    });
    await waitFor(() =>
      expect(instance.state.get().hasInFlightUploads).toBe(false)
    );
    return { mount, instance, backend };
  }

  /** The text every polite or assertive live region holds, joined. */
  function liveText(): string {
    return liveRegions()
      .map((region) => region.textContent ?? '')
      .join(' ');
  }

  it('keeps every file, shows the limit error, and blocks the send', async () => {
    const { mount, instance, backend } = await overLimitChat();
    try {
      await changeView(instance, ViewType.MAIN_WINDOW);
      expect(
        instance.state.get().pendingUploads.map(({ file }) => file.name)
      ).toEqual(['first.txt', 'second.txt']);
      await waitFor(() => expect(shownText(mount.host)).toContain(LIMIT_ERROR));
      const preSends = recordEvents(instance, [BusEventType.PRE_SEND]);
      const send = getByTestId(PageObjectId.INPUT_SEND);
      expect(isDisabled(send)).toBe(true);
      await typeText('blocked');
      await click(send);
      await act(async () => {
        inputField().dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Enter',
            bubbles: true,
            composed: true,
            cancelable: true,
          })
        );
      });
      await pause(DELIVERY_WINDOW);
      expect(backend.requests).toHaveLength(0);
      expect(instance.state.get().pendingUploads).toHaveLength(2);
      let rejection: unknown;
      await act(async () => {
        rejection = await instance.messaging
          .send('from the host')
          .catch((error: unknown) => error);
      });
      expect(rejection).toBeInstanceOf(Error);
      expect((rejection as Error).message).toMatch(/upload\.maxFiles/);
      expect(preSends.events).toEqual([]);
      expect(backend.requests).toHaveLength(0);
      expect(instance.state.get().pendingUploads).toHaveLength(2);
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('clears the error and sends once the user removes a file', async () => {
    const { mount, instance, backend } = await overLimitChat();
    try {
      await changeView(instance, ViewType.MAIN_WINDOW);
      await waitFor(() => expect(shownText(mount.host)).toContain(LIMIT_ERROR));
      await click(byRole('button', 'Owned remove first.txt'));
      await waitFor(() =>
        expect(isDisabled(getByTestId(PageObjectId.INPUT_SEND))).toBe(false)
      );
      expect(shownText(mount.host)).not.toContain(LIMIT_ERROR);
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await waitFor(() => expect(backend.requests).toHaveLength(1));
      expect(backend.requests[0].request.input.structured_data).toEqual(
        SECOND_DATA
      );
      expect(instance.state.get().pendingUploads).toEqual([]);
    } finally {
      await act(async () => mount.unmount());
    }
  });

  it('announces the limit error to screen readers', async () => {
    const { mount, instance } = await overLimitChat();
    try {
      await changeView(instance, ViewType.MAIN_WINDOW);
      await waitFor(() => expect(liveText()).toContain(LIMIT_ANNOUNCEMENT));
    } finally {
      await act(async () => mount.unmount());
    }
  });

  // @covers response-type.option
  it('sends nothing from an option the user picks', async () => {
    const { mount, instance, backend } = await overLimitChat();
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await changeView(instance, ViewType.MAIN_WINDOW);
      await act(() =>
        instance.messaging.addMessage(
          responseOf('choices', [
            {
              response_type: MessageResponseTypes.OPTION,
              title: 'Continue?',
              options: [{ label: 'Yes', value: { input: { text: 'yes' } } }],
            },
          ])
        )
      );
      const preSends = recordEvents(instance, [BusEventType.PRE_SEND]);
      await click(await waitFor(() => byRole('button', 'Yes')));
      await pause(DELIVERY_WINDOW);
      expect(preSends.events).toEqual([]);
      expect(backend.requests).toHaveLength(0);
      expect(instance.state.get().pendingUploads).toHaveLength(2);
      expect(shownText(mount.host)).toContain(LIMIT_ERROR);
    } finally {
      logged.mockRestore();
      await act(async () => mount.unmount());
    }
  });

  // @covers instance.messaging.restartConversation
  it('still sends the welcome request after a restart, without the files', async () => {
    const { mount, instance, backend } = await overLimitChat();
    try {
      await changeView(instance, ViewType.MAIN_WINDOW);
      await act(async () => {
        await instance.messaging.restartConversation();
      });
      await waitFor(() => expect(sendSources(backend)).toContain(WELCOME));
      expect(instance.state.get().status).not.toBe('error');
      const welcome = backend.requests[sendSources(backend).indexOf(WELCOME)];
      const fields = welcome.request.input.structured_data?.fields ?? [];
      expect(fields).not.toContainEqual(FIRST_DATA.fields[0]);
      expect(fields).not.toContainEqual(SECOND_DATA.fields[0]);
      expect(instance.state.get().pendingUploads).toHaveLength(2);
      await waitFor(() => expect(shownText(mount.host)).toContain(LIMIT_ERROR));
    } finally {
      await act(async () => mount.unmount());
    }
  });

  // @covers config.upload
  it('shows the files and lets the user remove them while upload.isOn is off', async () => {
    const { mount, instance, backend } = await overLimitChat({ isOn: false });
    try {
      await changeView(instance, ViewType.MAIN_WINDOW);
      await waitFor(() => expect(shownText(mount.host)).toContain(LIMIT_ERROR));
      expect(isDisabled(getByTestId(PageObjectId.INPUT_SEND))).toBe(true);
      const remove = byRole('button', 'Owned remove first.txt');
      remove.focus();
      await click(remove);
      await waitFor(() =>
        expect(instance.state.get().pendingUploads).toHaveLength(1)
      );
      expect(shownText(mount.host)).not.toContain(LIMIT_ERROR);
      // The list leaves with the last file over the limit, so the chat announces the removal and keeps focus.
      await waitFor(() => expect(liveText()).toContain('Owned file removed'));
      expect(focusIsInInput()).toBe(true);
      await typeText('under the limit');
      await click(getByTestId(PageObjectId.INPUT_SEND));
      await waitFor(() => expect(backend.requests).toHaveLength(1));
      expect(backend.requests[0].request.input.structured_data).toEqual(
        SECOND_DATA
      );
    } finally {
      await act(async () => mount.unmount());
    }
  });
});

// @covers event.pre:send config.messaging.customSendMessage state.messages
describe('a send whose pre:send handler edits the text', () => {
  contractSetup();

  it('sends, stores, and shows the edit', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const mount = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const { instance } = mount;
    instance.on({
      type: BusEventType.PRE_SEND,
      handler: (event: BusEventPreSend) => {
        event.data.input.text = 'Edited for the assistant';
      },
    });
    await act(() => instance.messaging.send('Typed by the user'));
    expect(backend.requests[0].request.input.text).toBe(
      'Edited for the assistant'
    );
    expect(instance.state.get().messages[0]).toMatchObject({
      input: { text: 'Edited for the assistant' },
    });
    await waitFor(() =>
      expect(mainPanelText()).toContain('Edited for the assistant')
    );
    expect(mainPanelText()).not.toContain('Typed by the user');
  });
});
