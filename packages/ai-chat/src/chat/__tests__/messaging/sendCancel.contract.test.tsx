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
  MessageResponseTypes,
  PageObjectId,
  type BusEventPreSend,
  type ChatInstance,
  type StructuredData,
} from '../../../aiChatEntry';
import {
  byRole,
  click,
  contractChat,
  contractSetup,
  fakeBackend,
  getByTestId,
  inputField,
  mainPanelText,
  pause,
  recordEvents,
  responseOf,
  typeText,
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
  it('from the input leaves the input empty and shows nothing', async () => {
    const backend = fakeBackend({ autoResolve: true });
    const mount = await contractChat({
      openChatByDefault: true,
      messaging: {
        skipWelcome: true,
        customSendMessage: backend.customSendMessage,
      },
    });
    const { instance } = mount;
    await waitFor(() => expect(instance.state.get().status).toBe('ready'));
    cancelSendsOf(instance, 'typed then canceled');
    await typeText('typed then canceled');
    await click(getByTestId(PageObjectId.INPUT_SEND));
    await pause(DELIVERY_WINDOW);
    expect(inputField().value).toBe('');
    expect(instance.state.get().messages).toEqual([]);
    expect(mainPanelText()).not.toContain('typed then canceled');
    expect(backend.requests).toHaveLength(0);
  });
});

// @covers event.pre:send config.messaging.customSendMessage state.messages
describe('a send whose pre:send handler edits the text', () => {
  contractSetup();

  it('sends and stores the edit, while the bubble shows what was typed', async () => {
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
    await waitFor(() => expect(mainPanelText()).toContain('Typed by the user'));
    expect(mainPanelText()).not.toContain('Edited for the assistant');
  });
});
