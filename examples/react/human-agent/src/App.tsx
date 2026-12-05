/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Human agent
 *
 * Demonstrates: handing the conversation off to a live agent through
 * `serviceDeskFactory`, including the `useMemo` pattern that keeps the
 * factory reference stable so the active session is not torn down on every
 * render. The page saves the chat's state through `persistedState`, so a live
 * agent chat reconnects after a reload.
 *
 * APIs exercised:
 *   - `ChatCustomElement`
 *   - `PublicConfig.serviceDeskFactory`
 *   - `ServiceDesk` (see `./mockServiceDesk.ts`)
 *   - `PublicConfig.persistedState` (see `./savedChatState.ts`)
 *
 * Start reading at: `Chat()` and the memoized `serviceDeskFactory`.
 */

import {
  ChatCustomElement,
  PublicConfig,
  ServiceDesk,
  ServiceDeskFactoryParameters,
} from '@carbon/ai-chat';
import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { customSendMessage } from './customSendMessage';
import { MockServiceDesk } from './mockServiceDesk';
import { loadChatState, saveChatState } from './savedChatState';
import '@carbon/styles/css/styles.css';

function Chat() {
  // Read the saved state when the chat mounts, once. The chat reads
  // `initialState` only when it boots, so a later change to it does nothing.
  const [initialState] = useState(loadChatState);

  // Memoize so the same factory reference is reused across renders;
  // a new reference would tear down and re-create the active service desk session.
  const serviceDeskFactory = useMemo(() => {
    const factory = (parameters: ServiceDeskFactoryParameters) => {
      // Replace with a real production implementation.
      return Promise.resolve(new MockServiceDesk(parameters) as ServiceDesk);
    };
    return factory;
  }, []);

  const config: PublicConfig = useMemo(
    () => ({
      messaging: {
        customSendMessage,
      },
      serviceDeskFactory,
      // Save the chat's state and pass it back on the next load. It includes
      // whether an agent chat was live and what the desk saved, so the chat
      // reconnects after a reload and the desk gets its state back.
      persistedState: {
        initialState,
        onStateChange: saveChatState,
      },
      layout: {
        // Disable the default chrome frame so the host page controls layout.
        showFrame: false,
      },
      // Auto-open on load so the human-agent flow is immediately visible.
      openChatByDefault: true,
    }),
    [serviceDeskFactory, initialState]
  );

  return <ChatCustomElement className="chat-custom-element" {...config} />;
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<Chat />);
