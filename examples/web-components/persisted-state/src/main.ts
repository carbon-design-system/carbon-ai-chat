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
 * survives the reload, along with the rest of the session state the chat
 * keeps.
 *
 * APIs exercised:
 *   - `<cds-aichat-custom-element>` (custom element)
 *   - `PublicConfig.persistedState` (`initialState`, `onStateChange`)
 *   - `PublicConfig.disclaimer`
 *   - `VERSION` and `PersistableState` (see `./savedChatState.ts`)
 *
 * Start reading at: `connectedCallback()` and `render()`, then
 * `./savedChatState.ts`.
 */

import '@carbon/ai-chat/dist/es/web-components/cds-aichat-custom-element/index.js';

import { type PublicConfig } from '@carbon/ai-chat';
import { css, html, LitElement } from 'lit';
import { customElement } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';
import { loadChatState, saveChatState } from './savedChatState';

const messaging: PublicConfig['messaging'] = {
  customSendMessage,
};

// The accepted disclaimer is part of the saved state, so it asks only on the
// first visit.
const disclaimer: PublicConfig['disclaimer'] = {
  isOn: true,
  disclaimerHTML:
    '<p>This chat is a demo. Accept to start, then reload the page: the chat remembers that you accepted.</p>',
};

@customElement('my-app')
export class Demo extends LitElement {
  static styles = css`
    .chat-custom-element {
      height: 100vh;
      width: 100vw;
    }
  `;

  persistedState: PublicConfig['persistedState'] = {};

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
    // persistedState: the chat keeps nothing across a reload on its own. It
    // boots from `initialState` and reports each change to `onStateChange`;
    // the page stores that value wherever it likes.
    // layout.showFrame is disabled so the chat fills the host element.
    // openChatByDefault opens the chat on the first visit; after that, the
    // saved view decides.
    return html`
      <cds-aichat-custom-element
        class="chat-custom-element"
        .messaging=${messaging}
        .disclaimer=${disclaimer}
        .persistedState=${this.persistedState}
        .layout=${{ showFrame: false }}
        .openChatByDefault=${true}></cds-aichat-custom-element>
    `;
  }
}
