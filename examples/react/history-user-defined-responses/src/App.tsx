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
 * showing that the newest response in `state.messages` (read via
 * `instance.state.get()` and tracked via `instance.state.select`) identifies
 * only the most-recent card as active across a multi-card view.
 *
 * APIs exercised:
 *   - `ChatCustomElement` from `@carbon/ai-chat`
 *   - `messaging.customLoadHistory` (see `./customLoadHistory.ts`)
 *   - `instance.messaging.clearConversation` / `insertHistory`
 *   - `renderUserDefinedResponse` (see `./renderUserDefinedResponse.tsx`)
 *   - `instance.state.get` / `instance.state.select` for the newest response in `messages`
 *   - `MessageResponseTypes.USER_DEFINED` (see `./customSendMessage.ts`)
 *
 * Start reading at: `App()` then `onBeforeRender`.
 */

import {
  ChatCustomElement,
  ChatInstance,
  Message,
  PublicConfig,
} from '@carbon/ai-chat';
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

// The newest response in the conversation, whether or not its turn has ended. Requests have `input` and responses have `output`, so this skips the user's messages.
function newestResponseID(messages: readonly Message[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if ('output' in messages[index]) {
      return messages[index].id ?? null;
    }
  }
  return null;
}

function App() {
  const [latestResponseID, setLatestResponseID] = useState<string | null>(null);

  function onBeforeRender(instance: ChatInstance) {
    // Order is load-bearing: seed → select → insertHistory. If insertHistory ran first, the restored messages would land before the listener exists and the seeded null would stick.
    const initialState = instance.state.get();
    setLatestResponseID(newestResponseID(initialState.messages));

    // instance.state.select mirrors the newest response ID into React state so each user-defined card can re-render when the latest response in the conversation changes (including the change from insertHistory below). The listener runs only when that ID changes.
    instance.state.select(
      (state) => newestResponseID(state.messages),
      (responseID) => setLatestResponseID(responseID)
    );

    // Auto-rehydrate so the example surface has multiple user_defined cards from the start. clearConversation runs first because insertHistory appends; on a fresh chat it is idempotent and defends against re-entry if onBeforeRender ever fires twice.
    void (async () => {
      const historyData = await customLoadHistory(instance);
      await instance.messaging.clearConversation();
      instance.messaging.insertHistory(historyData);
    })();
  }

  const renderUserDefinedResponse = useMemo(
    () => renderUserDefinedResponseFactory(latestResponseID),
    [latestResponseID]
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
