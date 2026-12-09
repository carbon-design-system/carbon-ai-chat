/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import {
  BusEventType,
  ChatContainer,
  ChatUIInstance,
  ChatUIConfig,
} from '@carbon/ai-chat';
import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

// These functions hook up to your back-end.
import { customSendMessage } from './customSendMessage';
// This function returns a React component for user defined responses.
import { renderUserDefinedResponseFactory } from './renderUserDefinedResponse';

// Import the SCSS with the Plex font override — this must come before any
// other @carbon/styles import so the $css--font-face and $font-families
// configuration takes effect first.
import './styles.scss';

/**
 * Define your config outside your React component, or wrap it in useMemo /
 * useCallback if it must live inside.
 *
 * Carbon AI Chat applies config changes in place — a new config object does not
 * restart the chat or your conversation. But a fresh reference on every render
 * makes the chat re-render more than it needs to, and makes any effect you key
 * on the config run every render. Keep the reference stable.
 */
const config: ChatUIConfig = {
  messaging: {
    customSendMessage,
  },
};

function App() {
  const [activeResponseID, setActiveResponseId] = useState<string | null>(null);

  function onBeforeRender(instance: ChatUIInstance) {
    window.chatInstance = instance;
    const initialState = instance.getState();
    setActiveResponseId(initialState.activeResponseID ?? null);

    instance.on({
      type: BusEventType.STATE_CHANGE,
      handler: (event: any) => {
        if (
          event.previousState?.activeResponseID !==
          event.newState?.activeResponseID
        ) {
          setActiveResponseId(event.newState.activeResponseID ?? null);
        }
      },
    });
  }

  const renderUserDefinedResponse = useMemo(
    () => renderUserDefinedResponseFactory(activeResponseID),
    [activeResponseID]
  );

  return (
    <ChatContainer
      {...config}
      // Set the instance into state for usage.
      onBeforeRender={onBeforeRender}
      renderUserDefinedResponse={renderUserDefinedResponse}
    />
  );
}

const root = createRoot(document.querySelector('#root') as Element);

root.render(<App />);
