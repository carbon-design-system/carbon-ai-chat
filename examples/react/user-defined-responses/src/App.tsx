/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — User-defined responses
 *
 * Demonstrates: rendering `user_defined` response items via
 * `renderUserDefinedResponse`, with `instance.state.select` tracking the
 * newest response in `state.messages` so each rendered card can show
 * whether it is the latest message in the conversation.
 *
 * APIs exercised:
 *   - `ChatCustomElement` from `@carbon/ai-chat`
 *   - `renderUserDefinedResponse` (see `./renderUserDefinedResponse.tsx`)
 *   - `instance.state.get` / `instance.state.select` for the newest response in `messages`
 *   - `MessageResponseTypes.USER_DEFINED` (see `./customSendMessage.ts`)
 *
 * Start reading at: `App()` and `renderUserDefinedResponseFactory`.
 */

import {
  ChatCustomElement,
  ChatInstance,
  Message,
  PublicConfig,
} from '@carbon/ai-chat';
import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { customSendMessage } from './customSendMessage';
import { renderUserDefinedResponseFactory } from './renderUserDefinedResponse';
import '@carbon/styles/css/styles.css';

const config: PublicConfig = {
  messaging: {
    customSendMessage,
  },
  layout: {
    // Hide the default chat frame chrome so the host page controls the visual container.
    showFrame: false,
  },
  // Auto-open on load so the example is interactive without an extra click.
  openChatByDefault: true,
};

// The newest response in the conversation, whether or not its turn has ended.
// Requests have `input` and responses have `output`, so this skips the user's messages.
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
    const initialState = instance.state.get();
    setLatestResponseID(newestResponseID(initialState.messages));

    // instance.state.select mirrors the newest response ID into React state so each
    // user-defined card can re-render when the latest response in the conversation changes.
    // The listener runs only when that ID changes, not on every new message.
    instance.state.select(
      (state) => newestResponseID(state.messages),
      (responseID) => setLatestResponseID(responseID)
    );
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
