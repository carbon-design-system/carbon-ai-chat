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
 * Demonstrates: selecting public chat state with `instance.state.select` to
 * mirror it into the host UI. Tracks `homeScreenState.isHomeScreenOpen` and
 * reflects it in a status panel that sits next to the floating chat
 * launcher — the panel is the primary host surface so state transitions
 * are observable as the user opens the chat.
 *
 * APIs exercised:
 *   - `<cds-aichat-container>`
 *   - `instance.state.get()` for the initial snapshot
 *   - `instance.state.select()` for focused updates
 *   - `PublicConfig.homescreen` (drives view transitions used in the demo)
 *
 * Start reading at: `onBeforeRender` and the `state.select` listener.
 */

import '@carbon/ai-chat/dist/es/web-components/cds-aichat-container/index.js';

import type { ChatInstance, PublicConfig } from '@carbon/ai-chat';
import { css, html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';

const config: PublicConfig = {
  messaging: {
    customSendMessage,
  },
  homescreen: {
    // Enable the homescreen so the demo has two distinct view states for
    // `homeScreenState.isHomeScreenOpen` to toggle between.
    isOn: true,
    // Greeting copy is what the user sees while `isHomeScreenOpen === true`.
    greeting: '👋 Hello!\n\nWelcome to Carbon AI Chat.',
    starters: {
      // Render conversation starter buttons so a click trivially flips the
      // homescreen state the host selects.
      isOn: true,
      buttons: [
        { label: 'What can you help me with?' },
        { label: 'Tell me about state management' },
        { label: 'How do I select public chat state?' },
      ],
    },
  },
};

@customElement('my-app')
export class Demo extends LitElement {
  static styles = css`
    .watch-state-host {
      padding: 16px;
    }
  `;

  @state()
  accessor instance!: ChatInstance;

  @state()
  accessor isHomescreenVisible: boolean = true;

  onBeforeRender = (instance: ChatInstance) => {
    this.instance = instance;

    // Seed the mirror from `instance.state.get()` because `state.select`
    // only calls its listener on changes; without this the panel would show
    // a stale value until the user first interacts with the chat.
    const initialState = instance.state.get();
    this.isHomescreenVisible = initialState.homeScreenState.isHomeScreenOpen;

    // Select `isHomeScreenOpen` to mirror it into the host UI. The listener
    // runs only when that value changes, so unrelated state changes don't
    // re-render the host.
    instance.state.select(
      (state) => state.homeScreenState.isHomeScreenOpen,
      (isHomescreen) => {
        this.isHomescreenVisible = isHomescreen;
      }
    );
  };

  render() {
    return html`
      <div class="watch-state-host">
        <h4>Current View State (via instance.state.get()):</h4>
        <p>${this.isHomescreenVisible ? 'Homescreen' : 'Chat View'}</p>
        <p>Watching state via instance.state.select()</p>
      </div>
      <cds-aichat-container
        .onBeforeRender=${this.onBeforeRender}
        .messaging=${config.messaging}
        .homescreen=${config.homescreen}></cds-aichat-container>
    `;
  }
}
