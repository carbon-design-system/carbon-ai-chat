/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { flushSync } from 'react-dom';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act, render, waitFor } from '@testing-library/react';
import { Chat } from '../Chat.js';
import { ChatContainer } from '../ChatContainer.js';
import type { ChatInstance } from '../../types/instance/ChatInstance.js';
import type HydrationBody from '../../chat/components/panels/native/HydrationBody.js';
import type { ChatMountState } from '../../chat/services/chatMountState.js';
import {
  createBaseConfig,
  getChatShadowRoot,
  setupAfterEach,
  setupBeforeEach,
} from '../../chat/__tests__/helpers/chat.js';

// Each wrapper case must boot from a fresh session, not the previous one's.
beforeEach(() => {
  setupBeforeEach();
  window.sessionStorage.clear();
  window.localStorage.clear();
});
afterEach(() => {
  setupAfterEach();
  window.sessionStorage.clear();
  window.localStorage.clear();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it.each([
  ['ChatContainer', ChatContainer],
  ['Chat', Chat],
] as const)(
  'keeps the loading spinner and notice when %s moves within one task',
  async (_name, Wrapper) => {
    let instance: ChatInstance;
    const before = vi.fn((chat: ChatInstance) => {
      instance = chat;
    });
    const after = vi.fn();
    const mounted = render(
      <Wrapper
        {...createBaseConfig()}
        className=""
        openChatByDefault
        onBeforeRender={before}
        onAfterRender={after}
      />
    );
    await waitFor(() => expect(after).toHaveBeenCalledTimes(1), {
      timeout: 5000,
    });
    const body = getChatShadowRoot().querySelector<HydrationBody>(
      'cds-aichat-hydration-body'
    );
    await waitFor(() =>
      expect(body.querySelector('cds-loading')).not.toBeNull()
    );
    const { viewState } = body as unknown as { viewState: ChatMountState };
    const announce = vi
      .spyOn(viewState.announcer, 'announce')
      .mockImplementation(() => {});
    act(() => instance.updateIsChatLoadingCounter('increase'));
    const notice =
      instance.serviceManager.store.getState().languagePack
        .window_ariaWindowLoading;
    await waitFor(() => expect(announce).toHaveBeenCalledWith(notice));
    const noticeCount = () =>
      announce.mock.calls.filter(([text]) => text === notice).length;
    expect(noticeCount()).toBe(1);
    const spinner = body.querySelector('cds-loading');
    const publicHost = mounted.container.firstElementChild;
    const parent = publicHost.parentNode;
    vi.useFakeTimers();
    await act(async () => {
      flushSync(() => {
        publicHost.remove();
        parent.appendChild(publicHost);
      });
      await body.updateComplete;
    });
    expect(getChatShadowRoot().querySelector('cds-aichat-hydration-body')).toBe(
      body
    );
    expect(body.querySelector('cds-loading')).toBe(spinner);
    await act(async () => {
      vi.advanceTimersByTime(401);
      await body.updateComplete;
    });
    expect(body.querySelector('cds-loading')).toBe(spinner);
    expect(noticeCount()).toBe(1);
    expect(before).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenCalledTimes(1);
  }
);

it('hydrates the server markup of Chat without a mismatch', async () => {
  const errors = vi.spyOn(console, 'error');
  const after = vi.fn();
  const chat = (
    <Chat
      {...createBaseConfig()}
      className="my-chat"
      id="support"
      openChatByDefault
      onAfterRender={after}
    />
  );
  const container = document.createElement('div');
  container.innerHTML = renderToString(chat);
  document.body.appendChild(container);
  const serverElement = container.firstElementChild;
  expect(serverElement.outerHTML).toBe(
    '<cds-aichat data-cds-aichat-react-host="" class="my-chat" id="support"></cds-aichat>'
  );

  const root = await act(async () => hydrateRoot(container, chat));
  await waitFor(() => expect(after).toHaveBeenCalledTimes(1), {
    timeout: 5000,
  });
  // React kept the server's element, and the chat started inside it.
  expect(container.firstElementChild).toBe(serverElement);
  expect(getChatShadowRoot()).not.toBeNull();
  expect(errors).not.toHaveBeenCalled();
  act(() => root.unmount());
  container.remove();
});
