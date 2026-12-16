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
 *   - `onViewPreChange` and `onViewChange` for the close and open animations,
 *     and `instance.changeView` for opening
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
  type BusEventViewPreChange,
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

/** With reduced motion the float CSS plays no animation and no animationend arrives. */
function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

@customElement('my-app')
export class Demo extends LitElement {
  @state() accessor phase: FloatPhase = 'closed';
  // The launcher renders only after the chat's first render, so a click
  // always finds an instance to open.
  @state() accessor instance: ChatInstance | null = null;
  private closingDone: (() => void) | null = null;

  // Render into light DOM so the page's float and launcher stylesheets
  // reach <cds-aichat> and <cds-aichat-launcher>.
  createRenderRoot() {
    return this;
  }

  onAfterRender = (instance: ChatInstance) => {
    this.instance = instance;
  };

  // The chat waits for the promise this returns before it closes, so its
  // contents stay in the window while the window animates out.
  onViewPreChange = (event: BusEventViewPreChange) => {
    const closing =
      event.oldViewState.mainWindow && !event.newViewState.mainWindow;
    if (!closing || reducedMotion()) {
      return undefined;
    }
    this.phase = 'closing';
    return new Promise<void>((resolve) => {
      this.closingDone = resolve;
    });
  };

  // Passing onViewChange tells <cds-aichat> that your element shows and
  // hides it, so it doesn't collapse itself while closed. The float classes
  // do it instead.
  onViewChange = (event: BusEventViewChange) => {
    if (!event.newViewState.mainWindow) {
      this.phase = 'closed';
    } else {
      this.phase = reducedMotion() ? 'open' : 'opening';
    }
  };

  onAnimationEnd = (event: AnimationEvent) => {
    // Animations inside the chat bubble up too. Count only the window's own.
    if (event.target !== event.currentTarget) {
      return;
    }
    if (this.phase === 'opening') {
      this.phase = 'open';
    } else if (this.phase === 'closing') {
      this.closingDone?.();
      this.closingDone = null;
    }
  };

  render() {
    // `--hidden` uses visibility: hidden, which also takes the launcher out
    // of the tab order and the accessibility tree while the window is up.
    const launcherClass =
      this.phase === 'closed'
        ? 'cds-aichat-launcher'
        : 'cds-aichat-launcher cds-aichat-launcher--hidden';
    return html`
      <cds-aichat
        class=${FLOAT_CLASSES[this.phase]}
        .messaging=${config.messaging}
        .launcher=${config.launcher}
        .onAfterRender=${this.onAfterRender}
        .onViewPreChange=${this.onViewPreChange}
        .onViewChange=${this.onViewChange}
        @animationend=${this.onAnimationEnd}></cds-aichat>
      ${
        this.instance
          ? html`<cds-aichat-launcher
              class=${launcherClass}
              ai-enabled
              closed-label="Open chat"
              @cds-aichat-launcher-toggle=${() =>
                this.instance?.changeView(
                  ViewType.MAIN_WINDOW
                )}></cds-aichat-launcher>`
          : nothing
      }
    `;
  }
}
