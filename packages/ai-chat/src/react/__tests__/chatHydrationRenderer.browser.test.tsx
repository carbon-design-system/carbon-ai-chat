/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A page that server-renders `Chat` and also loads a web-component entry has
 * a default renderer installed. The server's `cds-aichat` upgrades as soon as
 * the element is defined, and Lit renders its inner container in a microtask,
 * long before React hydrates and hands over its own renderer. The chat must
 * wait for React's renderer instead of booting with the default one and an
 * empty config. Only a real browser upgrades and hydrates in that order.
 */

import React, { act } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import { Chat } from '../Chat.js';
import { installDefaultRenderer } from '../../web-components/shared/react-renderer.js';
import type { ChatInstance } from '../../types/instance/ChatInstance.js';
import { createBaseConfig } from '../../chat/__tests__/helpers/chat.js';

// Stands in for the default renderer a web-component entry installs. It never
// renders, so a chat that boots with it never finishes starting.
const defaultMount = vi.fn(() => ({ render: vi.fn(), unmount: vi.fn() }));
installDefaultRenderer({ mount: defaultMount });

/** Lets every microtask and one task run, as before a real hydration call. */
function nextTask() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

let container: HTMLDivElement;

beforeEach(() => {
  window.sessionStorage.clear();
  window.localStorage.clear();
  defaultMount.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  container.remove();
});

it('boots server markup with React renderer, not the default one', async () => {
  const before = vi.fn<(instance: ChatInstance) => void>();
  const after = vi.fn();
  const chat = (
    <Chat
      {...createBaseConfig()}
      className="my-chat"
      header={{ title: 'Hydrated' }}
      openChatByDefault
      onBeforeRender={before}
      onAfterRender={after}
    />
  );
  // The element is already defined, so the server markup upgrades at once.
  container.innerHTML = renderToString(chat);
  await nextTask();
  expect(defaultMount).not.toHaveBeenCalled();

  const root = await act(async () => hydrateRoot(container, chat));
  await vi.waitFor(() => expect(after).toHaveBeenCalledTimes(1), {
    timeout: 10000,
  });
  expect(defaultMount).not.toHaveBeenCalled();
  expect(before).toHaveBeenCalledTimes(1);
  const instance = before.mock.calls[0][0];
  expect(instance.getState().viewState.mainWindow).toBe(true);
  await act(async () => root.unmount());
});

it('waits without booting while React has not hydrated the markup', async () => {
  container.innerHTML = renderToString(
    <Chat {...createBaseConfig()} className="my-chat" openChatByDefault />
  );
  for (let index = 0; index < 5; index += 1) {
    await nextTask();
  }
  expect(defaultMount).not.toHaveBeenCalled();
});

it('boots a client-rendered Chat with React renderer, as before', async () => {
  const after = vi.fn();
  const root = createRoot(container);
  await act(async () =>
    root.render(
      <Chat
        {...createBaseConfig()}
        className="my-chat"
        openChatByDefault
        onAfterRender={after}
      />
    )
  );
  await vi.waitFor(() => expect(after).toHaveBeenCalledTimes(1), {
    timeout: 10000,
  });
  expect(defaultMount).not.toHaveBeenCalled();
  await act(async () => root.unmount());
});

it('still boots a plain cds-aichat with the default renderer', async () => {
  container.innerHTML = '<cds-aichat></cds-aichat>';
  await vi.waitFor(() => expect(defaultMount).toHaveBeenCalledTimes(1));
});
