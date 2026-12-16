/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Float (Web components)
 *
 * Demonstrates: a floating chat window that opens from a launcher button in
 * the corner of the page. `<cds-aichat>` renders the chat, the shipped
 * float-layout CSS places it, and your element owns the launcher and the
 * open and closed state. This is the canonical reference for the float /
 * launcher chat shape in Lit.
 *
 * APIs exercised:
 *   - `<cds-aichat>` (custom element), styled with `chat-float-layout.css`
 *   - `<cds-aichat-launcher>` (custom element), styled with
 *     `chat-launcher-layout.css`
 *   - `onViewChange` and `instance.changeView` for opening and closing
 *   - `PublicConfig.launcher.isOn` (off, so only your launcher shows)
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`)
 *
 * Start reading at: the `config` constant and the `Demo` element below.
 */

import '@carbon/ai-chat/css/chat-float-layout.css';
import '@carbon/ai-chat/css/chat-launcher-layout.css';
import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';
import '@carbon/ai-chat-components/es/components/launcher/index.js';

import {
  type BusEventViewChange,
  type ChatInstance,
  type PublicConfig,
  ViewType,
} from '@carbon/ai-chat';
import { html, LitElement, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';

import { customSendMessage } from './customSendMessage';

const config: PublicConfig = {
  messaging: {
    // route every outbound user turn through a local mock so the example runs
    // with no network dependency. Replace with a real production implementation.
    customSendMessage,
  },
  // Your element renders the launcher below, so turn off the chat's own.
  launcher: { isOn: false },
};

/** Where the window is in its open and close animation. */
type FloatPhase = 'closed' | 'opening' | 'open' | 'closing';

/** The float-layout classes for each phase. */
const FLOAT_CLASSES: Record<FloatPhase, string> = {
  closed: 'cds-aichat-float--close',
  // `--open` places and sizes the window; `--opening` plays the animation.
  opening: 'cds-aichat-float--open cds-aichat-float--opening',
  open: 'cds-aichat-float--open',
  // Keep `--open` so the window stays in place while it animates out.
  closing: 'cds-aichat-float--open cds-aichat-float--closing',
};

@customElement('my-app')
export class Demo extends LitElement {
  // Render into light DOM so the page's float and launcher stylesheets
  // reach <cds-aichat> and <cds-aichat-launcher>.
  createRenderRoot() {
    return this;
  }

  @state()
  accessor _phase: FloatPhase = 'closed';

  // The launcher renders only after the chat's first render, so a click
  // always finds an instance to open.
  @state()
  accessor _chatReady = false;

  private _instance: ChatInstance | null = null;

  // The chat reports a closed view while it starts. Until it has opened
  // once, a closed view needs no closing animation.
  private _hasOpened = false;

  updated(changed: Map<string | symbol, unknown>) {
    // With prefers-reduced-motion the float CSS plays no animation, so no
    // animationend arrives. Finish the phase straight away instead.
    if (
      changed.has('_phase') &&
      (this._phase === 'opening' || this._phase === 'closing') &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      this._phase = this._phase === 'opening' ? 'open' : 'closed';
    }
  }

  _onAfterRender = (instance: ChatInstance) => {
    this._instance = instance;
    this._chatReady = true;
  };

  // Passing onViewChange tells <cds-aichat> that your element shows and
  // hides it, so it doesn't collapse itself while closed. The float classes
  // do it instead.
  _onViewChange = (event: BusEventViewChange) => {
    if (event.newViewState.mainWindow) {
      this._hasOpened = true;
      this._phase = 'opening';
    } else if (this._hasOpened) {
      this._phase = 'closing';
    }
  };

  _onAnimationEnd = (event: AnimationEvent) => {
    // Animations inside the chat bubble up too; only the window's own count.
    if (event.target !== event.currentTarget) {
      return;
    }
    if (this._phase === 'opening') {
      this._phase = 'open';
    } else if (this._phase === 'closing') {
      this._phase = 'closed';
    }
  };

  _openChat = () => {
    void this._instance?.changeView(ViewType.MAIN_WINDOW);
  };

  render() {
    // `--hidden` uses visibility: hidden, which also takes the launcher out
    // of the tab order and the accessibility tree while the window is up.
    const launcherClass =
      this._phase === 'closed'
        ? 'cds-aichat-launcher'
        : 'cds-aichat-launcher cds-aichat-launcher--hidden';
    return html`
      <cds-aichat
        class=${FLOAT_CLASSES[this._phase]}
        .messaging=${config.messaging}
        .launcher=${config.launcher}
        .onAfterRender=${this._onAfterRender}
        .onViewChange=${this._onViewChange}
        @animationend=${this._onAnimationEnd}></cds-aichat>
      ${
        this._chatReady
          ? html`<cds-aichat-launcher
              class=${launcherClass}
              ai-enabled
              closed-label="Open chat"
              @cds-aichat-launcher-toggle=${this._openChat}></cds-aichat-launcher>`
          : nothing
      }
    `;
  }
}
