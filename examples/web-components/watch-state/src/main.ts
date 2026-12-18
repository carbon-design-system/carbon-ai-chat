/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Watch state (Web components)
 *
 * Demonstrates: subscribing to `BusEventType.STATE_CHANGE` to mirror chat
 * state into the host UI. Tracks `homeScreenState.isHomeScreenOpen` and
 * reflects it in a status panel beside the chat, which docks to the side
 * of the page with the shipped sidebar-layout CSS — the panel is the
 * primary host surface so state transitions are observable as the user
 * moves through the chat.
 *
 * APIs exercised:
 *   - `<cds-aichat>`, styled with `chat-sidebar-layout.css`
 *   - `PublicConfig.openChatByDefault` and `header.hideMinimizeButton`
 *   - `BusEventType.STATE_CHANGE`
 *   - `instance.getState()` for the initial snapshot
 *   - `PublicConfig.homescreen` (drives view transitions used in the demo)
 *
 * Start reading at: `onBeforeRender` and the `STATE_CHANGE` handler.
 */

import '@carbon/ai-chat/css/chat-sidebar-layout.css';
import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';

import {
  BusEventType,
  type BusEvent,
  type BusEventStateChange,
  type ChatInstance,
  type PublicConfig,
} from '@carbon/ai-chat';
import { html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';

const config: PublicConfig = {
  messaging: {
    customSendMessage,
  },
  // The sidebar has no control to reopen the chat, so it opens on load and
  // the minimize button goes.
  openChatByDefault: true,
  header: {
    hideMinimizeButton: true,
  },
  homescreen: {
    // Enable the homescreen so the demo has two distinct view states for
    // `homeScreenState.isHomeScreenOpen` to toggle between.
    isOn: true,
    // Greeting copy is what the user sees while `isHomeScreenOpen === true`.
    greeting: '👋 Hello!\n\nWelcome to Carbon AI Chat.',
    starters: {
      // Render conversation starter buttons so a click trivially flips the
      // homescreen state and triggers a STATE_CHANGE event.
      isOn: true,
      buttons: [
        { label: 'What can you help me with?' },
        { label: 'Tell me about state management' },
        { label: 'How do I use the STATE_CHANGE event?' },
      ],
    },
  },
};

@customElement('my-app')
export class Demo extends LitElement {
  // Render into light DOM so the page's sidebar stylesheet reaches the
  // chat's wrapper. The page styles live in index.html.
  createRenderRoot() {
    return this;
  }

  @state()
  accessor instance!: ChatInstance;

  @state()
  accessor isHomescreenVisible: boolean = true;

  onBeforeRender = (instance: ChatInstance) => {
    this.instance = instance;

    // Seed the mirror from `instance.getState()` because STATE_CHANGE only
    // fires on transitions; without this the panel would render empty until
    // the user first interacts with the chat.
    const initialState = instance.getState();
    this.isHomescreenVisible = initialState.homeScreenState.isHomeScreenOpen;

    // Subscribe to BusEventType.STATE_CHANGE to mirror chat state into the
    // host UI; this is the canonical hook for observing every public state
    // mutation emitted by ChatInstance.
    instance.on({
      type: BusEventType.STATE_CHANGE,
      handler: (event: BusEvent) => {
        const { previousState, newState } = event as BusEventStateChange;
        const isHomescreen = newState.homeScreenState.isHomeScreenOpen;
        // STATE_CHANGE fires for every state slice; gate the mirror update
        // on a real `isHomeScreenOpen` transition to avoid redundant Lit
        // re-renders on unrelated state changes.
        if (previousState?.homeScreenState.isHomeScreenOpen !== isHomescreen) {
          this.isHomescreenVisible = isHomescreen;
        }
      },
    });
  };

  render() {
    return html`
      <div class="watch-state-host">
        <h4>Current View State (via getState()):</h4>
        <p>${this.isHomescreenVisible ? 'Homescreen' : 'Chat View'}</p>
        <p>Watching state via STATE_CHANGE event</p>
      </div>
      <!-- cds-aichat-sidebar docks this wrapper to the inline-end edge. -->
      <div class="cds-aichat-sidebar">
        <cds-aichat
          class="watch-state-chat"
          .onBeforeRender=${this.onBeforeRender}
          .messaging=${config.messaging}
          .openChatByDefault=${config.openChatByDefault}
          .header=${config.header}
          .homescreen=${config.homescreen}></cds-aichat>
      </div>
    `;
  }
}
