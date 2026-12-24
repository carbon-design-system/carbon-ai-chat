/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Persisted state
 *
 * Demonstrates: keeping the chat's state across a page reload. The page saves
 * the value `persistedState.onStateChange` reports and passes it back as
 * `persistedState.initialState` on the next load, so the accepted disclaimer
 * and the open or closed window come back as the user left them. The saved
 * state holds no messages, so the page also saves the transcript and returns it
 * from `messaging.customLoadHistory`: the conversation comes back, and the home
 * screen stays closed.
 *
 * APIs exercised:
 *   - `ChatCustomElement`
 *   - `PublicConfig.persistedState` (`initialState`, `onStateChange`)
 *   - `PublicConfig.messaging.customLoadHistory`
 *   - `PublicConfig.disclaimer` and `PublicConfig.homescreen`
 *   - `VERSION`, `PersistableState` and `HistoryItem` (see `./savedChatState.ts`)
 *
 * Start reading at: `Chat()`, then `./savedChatState.ts`.
 */

import { ChatCustomElement, type PublicConfig } from '@carbon/ai-chat';
import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { customSendMessage } from './customSendMessage';
import { loadChatState, loadTranscript, saveChatState } from './savedChatState';
import '@carbon/styles/css/styles.css';

function Chat() {
  // Read the saved state when the chat mounts, once. The chat reads
  // `initialState` only when it boots, so a later change to it does nothing.
  const [initialState] = useState(loadChatState);

  const config: PublicConfig = useMemo(
    () => ({
      messaging: {
        customSendMessage,
        // The saved messages come back when the chat boots, so a reload keeps
        // the conversation and the home screen stays closed.
        customLoadHistory: async () => loadTranscript(),
      },
      // The accepted disclaimer is part of the saved state, so it asks only
      // on the first visit.
      disclaimer: {
        isOn: true,
        disclaimerHTML:
          '<p>This chat is a demo. Accept to start, then reload the page: the chat remembers that you accepted.</p>',
      },
      // The saved state also records whether the user left the home screen
      // (`homeScreenState`) and sent a message (`hasSentNonWelcomeMessage`).
      // With the transcript back, the chat stays in the conversation.
      homescreen: {
        isOn: true,
        greeting: 'Leave this screen, then reload the page.',
        starters: {
          isOn: true,
          buttons: [{ label: 'Start chatting' }],
        },
      },
      // With `persistedState` set, the page keeps the state. The chat boots
      // from `initialState` and reports each change to `onStateChange`.
      persistedState: {
        initialState,
        onStateChange: saveChatState,
      },
      layout: {
        // Disable the default frame so the host page controls layout.
        showFrame: false,
      },
      // Open on the first visit. After that, the saved view decides.
      openChatByDefault: true,
    }),
    [initialState]
  );

  return <ChatCustomElement className="chat-custom-element" {...config} />;
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<Chat />);
