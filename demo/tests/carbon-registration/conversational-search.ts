/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 */

import React from 'react';
import { createRoot } from 'react-dom/client';
import messages from '../../../packages/ai-chat/src/languages/en.json';

// Keep the package source under its own TypeScript settings, not the demo's strict settings.
const modules = import.meta.glob<Record<string, unknown>>([
  '../../../packages/ai-chat/src/chat/components/responseTypes/conversationalSearch/ConversationalSearch.tsx',
  '../../../packages/ai-chat/src/chat/contexts/ChatContext.ts',
  '../../../packages/ai-chat/src/chat/services/chatMountState.ts',
  '../../../packages/ai-chat/src/sdk/utils/i18n.ts',
]);

export async function mountConversationalSearch(root: HTMLElement) {
  const componentModule =
    await modules[
      '../../../packages/ai-chat/src/chat/components/responseTypes/conversationalSearch/ConversationalSearch.tsx'
    ]();
  const contextModule =
    await modules[
      '../../../packages/ai-chat/src/chat/contexts/ChatContext.ts'
    ]();
  const mountStateModule =
    await modules[
      '../../../packages/ai-chat/src/chat/services/chatMountState.ts'
    ]();
  const formatterModule =
    await modules['../../../packages/ai-chat/src/sdk/utils/i18n.ts']();
  const state = {
    languagePack: messages,
    config: { public: { locale: 'en', shouldSanitizeHTML: true } },
    // The markdown settings read the host markdown config from view state.
    view: { markdownConfig: undefined },
  };
  const store = {
    getState: () => state,
    subscribe: () => () => undefined,
    dispatch: (action: unknown) => action,
  };
  const item = {
    fullMessageID: 'fixture-response',
    item: {
      response_type: 'conversational_search',
      text: 'An answer with a citation.',
      citations: [
        { title: 'Source', text: 'Citation', url: 'https://example.com' },
      ],
    },
    ui_state: { id: 'fixture-item' },
  };
  const ConversationalSearch =
    componentModule.ConversationalSearch as React.ComponentType<
      Record<string, unknown>
    >;
  const ChatContext = contextModule.ChatContext as React.Context<unknown>;
  const ChatMountState = mountStateModule.ChatMountState as new (
    serviceManager: object,
    windowSize: { width: number; height: number }
  ) => unknown;
  const createIntl = formatterModule.createIntl as (config: {
    locale: string;
    messages: Record<string, string>;
  }) => unknown;
  // The chat's one view context: the store, formatter, and window size.
  const mountState = new ChatMountState(
    { store, intl: createIntl({ locale: 'en', messages }) },
    { width: innerWidth, height: innerHeight }
  );
  createRoot(root).render(
    React.createElement(
      ChatContext.Provider,
      { value: mountState },
      React.createElement(ConversationalSearch, {
        localMessageItem: item,
        scrollElementIntoView: () => undefined,
        isStreamingError: false,
      })
    )
  );
}
