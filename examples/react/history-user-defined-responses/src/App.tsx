/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — History + user-defined responses
 *
 * Demonstrates: rehydrating a conversation that contains multiple
 * `user_defined` cards via `customLoadHistory` + `insertHistory`, and
 * showing that `activeResponseId` (read via `instance.state.get()` and
 * tracked via `instance.state.select`) correctly identifies only the
 * most-recent card as active across a multi-card view.
 *
 * APIs exercised:
 *   - `ChatCustomElement` from `@carbon/ai-chat`
 *   - `messaging.customLoadHistory` (see `./customLoadHistory.ts`)
 *   - `instance.messaging.clearConversation` / `insertHistory`
 *   - `renderUserDefinedResponse` (see `./renderUserDefinedResponse.tsx`)
 *   - `instance.state.get` / `instance.state.select` for `activeResponseId`
 *   - `MessageResponseTypes.USER_DEFINED` (see `./customSendMessage.ts`)
 *
 * Start reading at: `App()` then `onBeforeRender`.
 */

import { ChatCustomElement, ChatInstance, PublicConfig } from '@carbon/ai-chat';
import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { customLoadHistory } from './customLoadHistory';
import { customSendMessage } from './customSendMessage';
import { renderUserDefinedResponseFactory } from './renderUserDefinedResponse';
import '@carbon/styles/css/styles.css';

const config: PublicConfig = {
  messaging: {
    customSendMessage,
    // Registered so it can be called from onBeforeRender; the example drives the rehydration manually rather than enabling history.isOn (which would also pull in the history-panel UI).
    customLoadHistory,
  },
  layout: {
    // Hide the default chat frame chrome so the host page controls the visual container.
    showFrame: false,
  },
  // Auto-open on load so the rehydrated cards are visible without an extra click.
  openChatByDefault: true,
};

function App() {
  const [activeResponseId, setActiveResponseId] = useState<string | null>(null);

  function onBeforeRender(instance: ChatInstance) {
    // Order is load-bearing: seed → select → insertHistory. If insertHistory ran first, the activeResponseId change would land before the listener exists and the seeded null would stick.
    const initialState = instance.state.get();
    setActiveResponseId(initialState.activeResponseId ?? null);

    // instance.state.select mirrors activeResponseId into React state so each user-defined card can re-render when the latest response in the conversation changes (including the change from insertHistory below). The listener runs only when activeResponseId changes.
    instance.state.select(
      (state) => state.activeResponseId,
      (activeResponseId) => setActiveResponseId(activeResponseId ?? null)
    );

    // Auto-rehydrate so the example surface has multiple user_defined cards from the start. clearConversation runs first because insertHistory appends; on a fresh chat it is idempotent and defends against re-entry if onBeforeRender ever fires twice.
    void (async () => {
      const historyData = await customLoadHistory(instance);
      await instance.messaging.clearConversation();
      instance.messaging.insertHistory(historyData);
    })();
  }

  const renderUserDefinedResponse = useMemo(
    () => renderUserDefinedResponseFactory(activeResponseId),
    [activeResponseId]
  );

  return (
    <ChatCustomElement
      className="chat-custom-element"
      {...config}
      onBeforeRender={onBeforeRender}
      renderUserDefinedResponse={renderUserDefinedResponse}
    />
  );
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<App />);
