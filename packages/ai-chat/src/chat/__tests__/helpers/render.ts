/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React from 'react';
import { cleanup, render, waitFor, act } from '@testing-library/react';
// Production defers this module for SSR. Load it here so cold Jest transforms
// finish before tests start timing mount readiness.
import '../../ChatAppEntry.js';
import { ChatContainer } from '../../../react/ChatContainer.js';
import type { PublicConfig } from '../../../types/config/PublicConfig.js';
import type { ChatInstance } from '../../../types/instance/ChatInstance.js';
import type { AppStore } from '../../../sdk/store/appStore.js';
import type { AppState } from '../../../types/state/AppState.js';
import type { ServiceManager } from '../../../sdk/services/ServiceManager.js';
import { MessageResponseTypes } from '../../../types/messaging/Messages.js';
import { chatStore } from '../../services/attachChatView.js';

/**
 * Adds a message holding one `user_defined` item, so a host's
 * `renderUserDefinedResponse` gets a slot to render into.
 */
export async function addUserDefinedResponse(
  instance: ChatInstance,
  id: string,
  userDefined: Record<string, unknown> = {}
) {
  await act(async () => {
    await instance.messaging.addMessage({
      id,
      output: {
        generic: [
          {
            response_type: MessageResponseTypes.USER_DEFINED,
            user_defined: userDefined,
          },
        ],
      },
    });
  });
}

/**
 * The element that hosts the chat app: `cds-aichat-container`, and the app
 * lives in its shadow root. `ChatContainer` renders it in the page; `Chat` and
 * `cds-aichat` render it in their own shadow root.
 *
 * @param root - Where to search. Defaults to the whole document.
 */
export function getChatHost(root: ParentNode = document): HTMLElement | null {
  return (
    root.querySelector<HTMLElement>('cds-aichat-container') ??
    root
      .querySelector('cds-aichat')
      ?.shadowRoot?.querySelector<HTMLElement>('cds-aichat-container') ??
    null
  );
}

/**
 * The shadow root the chat app renders into.
 *
 * @param root - Where to search for the host. Defaults to the whole document.
 */
export function getChatShadowRoot(
  root: ParentNode = document
): ShadowRoot | null {
  return getChatHost(root)?.shadowRoot ?? null;
}

/**
 * Interface for the return value when rendering chat with store access.
 */
export interface ChatInstanceWithStore {
  instance: ChatInstance;
  store: AppStore<AppState>;
  serviceManager: ServiceManager;
}

/**
 * Renders a ChatContainer and returns the ChatInstance once the chat has
 * rendered.
 *
 * @param config - The PublicConfig to use for rendering
 * @returns Promise that resolves to the ChatInstance
 */
export const renderChatAndGetInstance = async (
  config: PublicConfig
): Promise<ChatInstance> => {
  let capturedInstance: ChatInstance | null = null;
  let rendered = false;
  const onBeforeRender = vi.fn((instance) => {
    capturedInstance = instance;
  });
  // The chat hands the instance over before it renders, so callers that go on
  // to drive the UI have to wait for the render too.
  const onAfterRender = vi.fn(() => {
    rendered = true;
  });

  render(
    React.createElement(ChatContainer, {
      ...config,
      onBeforeRender,
      onAfterRender,
    })
  );

  await waitFor(
    () => {
      expect(capturedInstance).not.toBeNull();
      expect(rendered).toBe(true);
    },
    { timeout: 5000 }
  );

  return capturedInstance;
};

/**
 * Renders a ChatContainer and returns the ChatInstance along with store and serviceManager.
 * This is useful for tests that need to inspect or manipulate internal state.
 *
 * @param config - The PublicConfig to use for rendering
 * @returns Promise that resolves to an object containing instance, store, and serviceManager
 */
export const renderChatAndGetInstanceWithStore = async (
  config: PublicConfig
): Promise<ChatInstanceWithStore> => {
  const capturedInstance = await renderChatAndGetInstance(config);
  const serviceManager = capturedInstance.serviceManager;
  const store = chatStore(serviceManager);

  return {
    instance: capturedInstance,
    store,
    serviceManager,
  };
};

/**
 * Standard afterEach cleanup for tests.
 * Unmounts rendered React trees (running effect/component cleanup) before
 * clearing the DOM, so jsdom/Lit/timer state does not accumulate across the
 * many specs sharing a Jest worker.
 */
export const setupAfterEach = () => {
  cleanup();
  document.body.innerHTML = '';
};
