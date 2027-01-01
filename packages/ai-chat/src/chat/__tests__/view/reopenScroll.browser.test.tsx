/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * The message list keeps its place when a `ChatCustomElement` chat closes and
 * opens again. A React host gives the element its size back a moment after the
 * chat shows the list. That timing and the list's geometry are real only in a
 * browser.
 */

import React, { useState } from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { page } from 'vitest/browser';

import {
  type ChatInstance,
  MessageState,
  MessageResponseTypes,
  ViewType,
} from '../../../aiChatEntry';
import { ChatCustomElement } from '../../../react/ChatCustomElement';
import { nextFrame, settle } from '../helpers/browserScroll';
import { contractSetup } from '../helpers/contract';

const HOST_CSS = `
  .reopen-host { position: fixed; inset: 0; inline-size: 100vw; block-size: 100vh; }
  .reopen-host--box { inset: 40px auto auto 40px; inline-size: 420px; block-size: 560px; }
  .reopen-host--no-size { inline-size: 0; block-size: 0; overflow: hidden; }
  .reopen-host--no-height { block-size: 0; overflow: hidden; }
  .reopen-host--hidden { display: none; }
`;
const REPLY = 'A line of reply text that is long enough to wrap. '.repeat(8);

const replyTo = (text = '') => ({
  output: {
    generic: [
      { response_type: MessageResponseTypes.TEXT, text: `${text}. ${REPLY}` },
    ],
  },
});

/** How each host hides the element; without a class, the chat hides it. */
const HOSTS: [string, string, string | undefined][] = [
  ['leaves hiding to the chat', 'reopen-host', undefined],
  [
    'is a small box and leaves hiding to the chat',
    'reopen-host reopen-host--box',
    undefined,
  ],
  ['sets the size to 0 from state', 'reopen-host', 'reopen-host--no-size'],
  ['sets the height to 0 from state', 'reopen-host', 'reopen-host--no-height'],
  ['uses display: none from state', 'reopen-host', 'reopen-host--hidden'],
];
/** A request the chat doesn't answer, so a test can stream the reply. */
const STREAMED = 'Streamed';
/** Enough reopens for a small move on each one to add up. */
const REOPENS = 6;

let hostStyle: HTMLStyleElement;

beforeEach(() => {
  hostStyle = document.createElement('style');
  hostStyle.textContent = HOST_CSS;
  document.head.append(hostStyle);
});
afterEach(() => hostStyle.remove());

describe('message list after a reopen', () => {
  contractSetup();

  interface HostOptions {
    startsOpen?: boolean;
    /** Runs before the chat hides, after the host has taken its size away. */
    beforeHide?: () => Promise<void>;
    repliesOnly?: boolean;
  }

  async function mount(
    openClass: string,
    closedClass?: string,
    { startsOpen = true, beforeHide }: HostOptions = {}
  ) {
    await page.viewport(1280, 800);
    let instance: ChatInstance | undefined;
    const rendered = vi.fn();

    function Host() {
      const [isOpen, setIsOpen] = useState(startsOpen);
      return (
        <ChatCustomElement
          className={isOpen ? openClass : `${openClass} ${closedClass}`}
          openChatByDefault={startsOpen}
          messaging={{
            skipWelcome: true,
            customSendMessage: async (request, _options, chat) => {
              if (request.input.text !== STREAMED) {
                await chat.messaging.addMessage(replyTo(request.input.text));
              }
            },
          }}
          onBeforeRender={(chat) => {
            instance = chat;
          }}
          onAfterRender={rendered}
          {...(closedClass && {
            onViewChange: (event) => setIsOpen(event.newViewState.mainWindow),
          })}
          {...(beforeHide && {
            onViewPreChange: async (event) => {
              if (!event.newViewState.mainWindow) {
                setIsOpen(false);
                await beforeHide();
              }
            },
          })}
        />
      );
    }

    const { container } = render(<Host />);
    await waitFor(() => expect(rendered).toHaveBeenCalled());
    const { shadowRoot } = container.querySelector('cds-aichat-container')!;
    return { instance: instance!, root: shadowRoot! };
  }

  /** Mounts a chat whose last request rests at the top of the list. */
  async function fillChat(
    openClass: string,
    closedClass?: string,
    options: HostOptions = {}
  ) {
    const { startsOpen = true, repliesOnly = false } = options;
    const { instance, root } = await mount(openClass, closedClass, options);
    const list = () =>
      root.querySelector<HTMLElement>('.cds-aichat--messages__wrapper')!;
    const place = () => ({
      scrollTop: Math.round(list().scrollTop),
      height: list().clientHeight,
      spacer: root.querySelector<HTMLElement>('#chat-bottom-spacer')!
        .offsetHeight,
    });
    for (const text of ['One', 'Two', 'Three', 'Four', 'Five', 'Six']) {
      await (repliesOnly
        ? instance.messaging.addMessage(replyTo(text))
        : instance.send(text));
    }
    if (!startsOpen) {
      return { instance, list, place };
    }
    await expect
      .poll(() => list().scrollHeight)
      .toBeGreaterThan(list().clientHeight + 400);
    if (!repliesOnly) {
      await expect.poll(() => place().scrollTop).toBeGreaterThan(0);
      await expect.poll(() => place().spacer).toBeGreaterThan(0);
    }
    await settle(place);
    return { instance, list, place };
  }

  type Chat = Awaited<ReturnType<typeof fillChat>>;

  async function close({ instance, list, place }: Chat) {
    await instance.changeView(ViewType.LAUNCHER);
    await expect.poll(() => list().clientHeight).toBe(0);
    await settle(place);
  }

  async function open({ instance, list, place }: Chat) {
    await instance.changeView(ViewType.MAIN_WINDOW);
    await expect.poll(() => list().clientHeight).toBeGreaterThan(0);
    await settle(place);
  }

  /** Opens the chat and waits for the first frame its list has a height. */
  async function startOpening({ instance, list }: Chat) {
    await instance.changeView(ViewType.MAIN_WINDOW);
    while (!list().clientHeight) {
      await nextFrame();
    }
  }

  /** Returns a function that adds text to a streamed reply. */
  function streamInto({ instance }: Chat) {
    let text = '';
    return async (state = MessageState.STREAMING, more = REPLY) => {
      text += more;
      await instance.messaging.upsertMessage('streamed', state, () => ({
        id: 'streamed',
        output: {
          generic: [
            {
              response_type: MessageResponseTypes.TEXT,
              text,
              streaming_metadata: { id: '1' },
            },
          ],
        },
      }));
    };
  }

  it.each(HOSTS)(
    'keeps its place when the host %s',
    async (_name, openClass, closedClass) => {
      const chat = await fillChat(openClass, closedClass);
      const before = chat.place();
      for (let i = 0; i < REOPENS; i++) {
        await close(chat);
        await open(chat);
        expect(chat.place()).toEqual(before);
      }
    }
  );

  it.each(HOSTS)(
    'stays where the user scrolled to when the host %s',
    async (_name, openClass, closedClass) => {
      const chat = await fillChat(openClass, closedClass);
      chat.list().scrollTop -= 150;
      await settle(chat.place);
      const { scrollTop } = chat.place();
      const places: number[] = [];
      for (let i = 0; i < REOPENS; i++) {
        await close(chat);
        await open(chat);
        places.push(chat.place().scrollTop);
      }
      expect(places).toEqual(Array(REOPENS).fill(scrollTop));
    }
  );

  it('shows a request sent while the chat was closed', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    const before = chat.place();
    await close(chat);
    await chat.instance.send('Seven');
    await open(chat);
    // The new request rests at the top, with the same room below its reply.
    await expect.poll(() => chat.place().spacer).toBe(before.spacer);
    expect(chat.place().scrollTop).toBeGreaterThan(before.scrollTop);
  });

  it('shows a request that the chat closes on right away', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    const before = chat.place();
    void chat.instance.send('Seven');
    await close(chat);
    await open(chat);
    await expect.poll(() => chat.place().spacer).toBe(before.spacer);
    expect(chat.place().scrollTop).toBeGreaterThan(before.scrollTop);
  });

  it.each([
    ['at the last request', 0],
    ['where the user scrolled to', 150],
  ])(
    'keeps the list %s while the host slowly grows',
    async (_place, scrolledUp) => {
      const chat = await fillChat('reopen-host', 'reopen-host--no-height');
      chat.list().scrollTop -= scrolledUp;
      await settle(chat.place);
      const { scrollTop, height } = chat.place();
      await close(chat);
      hostStyle.append('.reopen-host { transition: block-size 1.5s linear; }');
      await chat.instance.changeView(ViewType.MAIN_WINDOW);
      await expect
        .poll(() => chat.place().height, { timeout: 5000 })
        .toBe(height);
      await settle(chat.place);
      expect(chat.place().scrollTop).toBe(scrollTop);
    }
  );

  it.each([0, 150])(
    'keeps a list %ipx above the last request there when the host turns as the chat opens',
    async (scrolledUp) => {
      const chat = await fillChat('reopen-host', 'reopen-host--no-size');
      chat.list().scrollTop -= scrolledUp;
      await settle(chat.place);
      const { scrollTop } = chat.place();
      await close(chat);
      await startOpening(chat);
      const turned = document.createElement('style');
      turned.textContent = '.reopen-host { inline-size: 500px; }';
      document.head.append(turned);
      await nextFrame();
      await nextFrame();
      turned.remove();
      await settle(chat.place);
      expect(chat.place().scrollTop).toBe(scrollTop);
    }
  );

  it('stays where the user scrolled to when a reply streams in as the chat opens', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    chat.list().scrollTop -= 150;
    await settle(chat.place);
    const { scrollTop } = chat.place();
    await close(chat);
    const stream = streamInto(chat);
    await chat.instance.changeView(ViewType.MAIN_WINDOW);
    for (let i = 0; i < 20; i++) {
      await stream();
      await nextFrame();
    }
    expect(chat.list().clientHeight).toBeGreaterThan(0);
    await stream(MessageState.COMPLETE);
    await settle(chat.place);
    expect(chat.place().scrollTop).toBe(scrollTop);
  });

  it.each([
    ['user', (chat: Chat) => (chat.list().scrollTop = 100)],
    ['host', (chat: Chat) => chat.instance.doAutoScroll({ scrollToTop: 100 })],
  ])(
    'keeps a scroll the %s makes before the rows settle',
    async (_who, scroll) => {
      const chat = await fillChat('reopen-host', 'reopen-host--no-size');
      const pinned = chat.place().scrollTop;
      await close(chat);
      await startOpening(chat);
      await nextFrame();
      scroll(chat);
      await nextFrame();
      await nextFrame();
      // The rows wrap differently, which moves the last request.
      hostStyle.append('.reopen-host { inline-size: 600px; }');
      await settle(chat.place);
      expect(chat.place().scrollTop).toBeLessThan(pinned - 200);
    }
  );

  it.each([1, 2, 4])(
    'keeps a scroll the host makes %i frames after the list shows',
    async (frames) => {
      const chat = await fillChat('reopen-host', 'reopen-host--no-size');
      const pinned = chat.place().scrollTop;
      await close(chat);
      await startOpening(chat);
      for (let i = 0; i < frames; i++) {
        await nextFrame();
      }
      chat.list().scrollTop = 100;
      await settle(chat.place);
      expect(chat.place().scrollTop).toBeLessThan(pinned - 200);
    }
  );

  it.each([
    ['before', false],
    ['after', true],
  ])(
    'shows a reply that ends %s a closed chat opens as if the chat had stayed open',
    async (_when, endsOpen) => {
      const places = [];
      for (const closes of [false, true]) {
        const chat = await fillChat('reopen-host', 'reopen-host--no-size');
        const stream = streamInto(chat);
        const reopen = () =>
          closes && chat.instance.changeView(ViewType.MAIN_WINDOW);
        await chat.instance.send(STREAMED);
        await stream();
        await settle(chat.place);
        if (closes) {
          await close(chat);
        }
        await stream();
        await stream();
        if (endsOpen) {
          await reopen();
        }
        for (let i = 0; i < 10; i++) {
          await stream(MessageState.STREAMING, 'More words. ');
          await nextFrame();
        }
        await stream(MessageState.COMPLETE);
        if (!endsOpen) {
          await settle(chat.place);
          await reopen();
          await expect.poll(() => chat.list().clientHeight).toBeGreaterThan(0);
        }
        await settle(chat.place);
        places.push(chat.place());
        cleanup();
      }
      expect(places[1]).toEqual(places[0]);
    }
  );

  it('keeps its place when the chat closes again before it settles', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    chat.list().scrollTop -= 150;
    await settle(chat.place);
    const { scrollTop } = chat.place();
    for (let i = 0; i < 3; i++) {
      await close(chat);
      await startOpening(chat);
    }
    await settle(chat.place);
    expect(chat.place().scrollTop).toBe(scrollTop);
  });

  /** A chat with a long reply, scrolled this far below the last request. */
  async function readLongReply(scrolledDown: number) {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    const atLastRequest = chat.place();
    await chat.instance.messaging.addMessage({
      id: 'long',
      ...replyTo(Array(60).fill(REPLY).join('\n\n')),
    });
    await settle(chat.place);
    chat.list().scrollTop += scrolledDown;
    await settle(chat.place);
    return { ...chat, atLastRequest };
  }

  it.each([
    ['far down', 2500],
    ['at the end of', 100000],
  ])('stays where the user reads %s a long reply', async (_where, down) => {
    const chat = await readLongReply(down);
    const { scrollTop } = chat.place();
    const places: number[] = [];
    for (let i = 0; i < REOPENS; i++) {
      await close(chat);
      await open(chat);
      places.push(chat.place().scrollTop);
    }
    expect(places).toEqual(Array(REOPENS).fill(scrollTop));
  });

  it('shows the end of a long reply that got shorter while the chat was closed', async () => {
    const chat = await readLongReply(100000);
    await page.viewport(500, 800);
    await settle(chat.place);
    chat.list().scrollTop = chat.list().scrollHeight;
    await settle(chat.place);
    const { scrollTop } = chat.place();
    await close(chat);
    await page.viewport(1280, 800);
    await open(chat);
    expect(chat.place().scrollTop).toBeLessThan(scrollTop - 500);
    const { scrollHeight, clientHeight } = chat.list();
    expect(
      Math.abs(scrollHeight - clientHeight - chat.place().scrollTop)
    ).toBeLessThan(3);
    // A place past the end of the reply needs a tall spacer, which leaves the list blank.
    expect(chat.place().spacer).toBeLessThan(3);
  });

  it('shows the last request when the reply below it was removed while the chat was closed', async () => {
    const chat = await readLongReply(2500);
    await close(chat);
    await chat.instance.messaging.removeMessages(['long']);
    await open(chat);
    expect(chat.place()).toEqual(chat.atLastRequest);
  });

  it('starts at the top when the conversation is cleared while the chat is closed', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    await close(chat);
    await chat.instance.messaging.clearConversation();
    await chat.instance.messaging.addMessage(replyTo('Seven'));
    await open(chat);
    expect(chat.place()).toMatchObject({ scrollTop: 0, spacer: 0 });
  });

  it('keeps its place after content above the messages grew', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--hidden');
    const above = document.createElement('div');
    above.style.blockSize = '40px';
    chat.list().prepend(above);
    await settle(chat.place);
    const { scrollTop } = chat.place();
    const places: number[] = [];
    for (let i = 0; i < REOPENS; i++) {
      await close(chat);
      await open(chat);
      places.push(chat.place().scrollTop);
    }
    expect(places).toEqual(Array(REOPENS).fill(scrollTop));
  });

  it('goes where the host scrolls to as it opens the chat', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    await close(chat);
    const opened = open(chat);
    await chat.instance.doAutoScroll({ scrollToTop: 0 });
    await opened;
    expect(chat.place().scrollTop).toBe(0);
  });

  it('stays near the reader in a list with no request', async () => {
    const chat = await fillChat('reopen-host reopen-host--box', undefined, {
      repliesOnly: true,
    });
    chat.list().scrollTop = 200;
    await settle(chat.place);
    const before = chat.place();
    await close(chat);
    await open(chat);
    expect(Math.abs(chat.place().scrollTop - before.scrollTop)).toBeLessThan(
      40
    );
  });

  it('rests at the last request when a chat that starts closed opens', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size', {
      startsOpen: false,
    });
    await open(chat);
    await expect.poll(() => chat.place().spacer).toBeGreaterThan(0);
    const { scrollHeight } = chat.list();
    const { scrollTop, height } = chat.place();
    expect(scrollHeight - height - scrollTop).toBeLessThan(3);
  });

  it('stays near the reader when the host shrinks before the chat hides', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size', {
      beforeHide: () => settle(() => null),
    });
    chat.list().scrollTop -= 150;
    await settle(chat.place);
    const before = chat.place();
    await close(chat);
    await open(chat);
    const moved = chat.place().scrollTop - before.scrollTop;
    expect(Math.abs(moved)).toBeLessThan(before.scrollTop / 2);
  });

  it('shows the reply when the host scrolls a closed chat that streams', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    const stream = streamInto(chat);
    await stream();
    await settle(chat.place);
    await close(chat);
    await chat.instance.doAutoScroll({ scrollToBottom: 0 });
    await settle(chat.place);
    await stream();
    await settle(chat.place);
    await open(chat);
    // A wrong place needs a tall spacer to reach it, which leaves the list blank.
    expect(chat.place().spacer).toBeLessThan(chat.place().height / 2);
  });

  it('stays near the reader after a resize during a streamed reply', async () => {
    const chat = await fillChat('reopen-host', 'reopen-host--no-size');
    const stream = streamInto(chat);
    await stream(MessageState.STREAMING, REPLY.repeat(12));
    await settle(chat.place);
    chat.list().scrollTop += 200;
    await settle(chat.place);
    await stream();
    await settle(chat.place);
    // The rows above the last request wrap onto more lines.
    await page.viewport(500, 800);
    await settle(chat.place);
    await stream(MessageState.COMPLETE);
    await settle(chat.place);
    chat.list().scrollTop -= 100;
    await settle(chat.place);
    const before = chat.place();
    await close(chat);
    await open(chat);
    const moved = chat.place().scrollTop - before.scrollTop;
    expect(Math.abs(moved)).toBeLessThan(40);
  });
});
