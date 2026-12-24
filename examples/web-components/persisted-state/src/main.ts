/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Persisted state (Web components)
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
 *   - `<cds-aichat-custom-element>` (custom element)
 *   - `PublicConfig.persistedState` (`initialState`, `onStateChange`)
 *   - `PublicConfig.messaging.customLoadHistory`
 *   - `PublicConfig.disclaimer` and `PublicConfig.homescreen`
 *   - `VERSION`, `PersistableState` and `HistoryItem` (see `./savedChatState.ts`)
 *
 * Start reading at: `connectedCallback()` and `render()`, then
 * `./savedChatState.ts`.
 */

import '@carbon/ai-chat/dist/es/web-components/cds-aichat-custom-element/index.js';

import { type PublicConfig } from '@carbon/ai-chat';
import { css, html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';
import { loadChatState, loadTranscript, saveChatState } from './savedChatState';

// The saved messages come back when the chat boots, so a reload keeps the
// conversation and the home screen stays closed.
const messaging: PublicConfig['messaging'] = {
  customSendMessage,
  customLoadHistory: async () => loadTranscript(),
};

// The accepted disclaimer is part of the saved state, so it asks only on the
// first visit.
const disclaimer: PublicConfig['disclaimer'] = {
  isOn: true,
  disclaimerHTML:
    '<p>This chat is a demo. Accept to start, then reload the page: the chat remembers that you accepted.</p>',
};

// The saved state also records whether the user left the home screen (`homeScreenState`) and sent a
// message (`hasSentNonWelcomeMessage`). With the transcript back, the chat stays in the conversation.
const homescreen: PublicConfig['homescreen'] = {
  isOn: true,
  greeting: 'Leave this screen, then reload the page.',
  starters: {
    isOn: true,
    buttons: [{ label: 'Start chatting' }],
  },
};

@customElement('my-app')
export class Demo extends LitElement {
  static styles = css`
    .chat-custom-element {
      height: 100vh;
      width: 100vw;
    }
  `;

  // Reactive, so a later mount passes the chat the value read for it.
  @state()
  accessor persistedState: PublicConfig['persistedState'] = {};

  connectedCallback(): void {
    super.connectedCallback();
    // Read the saved state each time the chat mounts. The chat reads
    // `initialState` only when it boots, so a later change to it does nothing.
    this.persistedState = {
      initialState: loadChatState(),
      onStateChange: saveChatState,
    };
  }

  render() {
    // persistedState: the page keeps the state. The chat boots from
    // `initialState` and reports each change to `onStateChange`.
    // layout.showFrame is disabled so the chat fills the host element.
    // openChatByDefault opens the chat on the first visit; after that, the
    // saved view decides.
    return html`
      <cds-aichat-custom-element
        class="chat-custom-element"
        .messaging=${messaging}
        .disclaimer=${disclaimer}
        .homescreen=${homescreen}
        .persistedState=${this.persistedState}
        .layout=${{ showFrame: false }}
        .openChatByDefault=${true}></cds-aichat-custom-element>
    `;
  }
}
