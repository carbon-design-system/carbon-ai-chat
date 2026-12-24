/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * A `--cds-aichat-*` token a host page sets reaches the painted chat. Each
 * message row reads `var(--cds-aichat-messages-max-width, …)` in its own
 * shadow root, and the value has to inherit through the chat's render root to
 * get there. Only a real browser computes that.
 */

import React from 'react';
import { act, render } from '@testing-library/react';
import { deepQuerySelector } from '@carbon/ai-chat-components/es/globals/utils/dom-utils.js';

import '../cds-aichat-container/index.js';
import { ChatContainer } from '../../react/ChatContainer.js';
import type { ChatInstance } from '../../types/instance/ChatInstance.js';
import type { PublicConfig } from '../../types/config/PublicConfig.js';
import { MessageResponseTypes } from '../../types/messaging/Messages.js';
import {
  createBaseConfig,
  setupAfterEach,
  setupBeforeEach,
} from '../../chat/__tests__/helpers/chat.js';
import { untilCalled, untilDom } from '../../chat/__tests__/helpers/waits.js';

// A width that is not the default, so a match is unambiguous.
const OVERRIDE = '301px';
const TOKEN = '--cds-aichat-messages-max-width';

const config = (): PublicConfig => ({
  ...createBaseConfig(),
  openChatByDefault: true,
  messaging: { skipWelcome: true },
});

async function bootReact(): Promise<ChatInstance> {
  const after = vi.fn();
  let instance: ChatInstance;
  render(
    <ChatContainer
      {...config()}
      onBeforeRender={(chat) => {
        instance = chat;
      }}
      onAfterRender={after}
    />
  );
  await untilCalled(after);
  return instance;
}

async function bootElement(): Promise<ChatInstance> {
  const after = vi.fn();
  let instance: ChatInstance;
  const element = document.createElement('cds-aichat-container');
  element.config = config();
  element.onBeforeRender = (chat): void => {
    instance = chat;
  };
  element.onAfterRender = after;
  document.body.appendChild(element);
  await untilCalled(after);
  return instance;
}

/** A message row, wherever the host's shadow roots put it. */
function findMessageRow(): HTMLElement | null {
  return deepQuerySelector(
    document.body,
    'cds-aichat-message-item-shell'
  ) as HTMLElement | null;
}

beforeEach(() => {
  setupBeforeEach();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

afterEach(() => {
  setupAfterEach();
  document.documentElement.style.removeProperty(TOKEN);
  window.sessionStorage.clear();
  window.localStorage.clear();
});

it.each([
  ['ChatContainer', bootReact],
  ['cds-aichat-container', bootElement],
] as const)(
  'a host-page CSS custom property overrides a --cds-aichat-* token in the running chat (%s)',
  async (_name, boot) => {
    const instance = await boot();
    await act(() =>
      instance.messaging.addMessage({
        id: 'token-probe',
        output: {
          generic: [{ response_type: MessageResponseTypes.TEXT, text: 'Hi' }],
        },
      })
    );
    let row: HTMLElement;
    await untilDom(document.body, () => {
      row = findMessageRow();
      expect(row).not.toBeNull();
    });

    // Baseline: the row uses the built-in default, not the override.
    expect(getComputedStyle(row).maxWidth).not.toBe(OVERRIDE);

    // The DOM equivalent of a page stylesheet rule
    // `:root { --cds-aichat-messages-max-width: … }`.
    document.documentElement.style.setProperty(TOKEN, OVERRIDE);

    await expect.poll(() => getComputedStyle(row).maxWidth).toBe(OVERRIDE);
  }
);
