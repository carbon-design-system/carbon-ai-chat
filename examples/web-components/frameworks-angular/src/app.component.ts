/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Example: Carbon AI Chat — Angular with a prefixed build
 *
 * Demonstrates: running the chat beside `carbon-components-angular` on one
 * page. Both use Carbon's `cds-*` tag names, so the chat comes from a copy
 * whose tags use the `acme` prefix instead. `npm run prefixed-build` writes
 * that copy to `vendor/ai-chat-acme/` before each start and build. The chat
 * floats in the corner and opens from a launcher that this component owns.
 *
 * APIs exercised:
 *   - `<acme-aichat>` (the prefixed `<cds-aichat>`), styled with
 *     `chat-float-layout.css`
 *   - `<acme-aichat-launcher>` (the prefixed `<cds-aichat-launcher>`), styled
 *     with `chat-launcher-layout.css`
 *   - `onViewPreChange` and `onViewChange` for the close and open animations,
 *     and `instance.changeView` for opening
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`)
 *   - `<cds-checkbox>` from `carbon-components-angular`
 *
 * Start reading at: the imports and the `template` below.
 */

// The layout stylesheets use class names only, so they style the prefixed
// elements as they are.
import '@carbon/ai-chat/css/chat-float-layout.css';
import '@carbon/ai-chat/css/chat-launcher-layout.css';

import {
  AfterViewInit,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  signal,
  ViewChild,
} from '@angular/core';
import { CheckboxModule } from 'carbon-components-angular/checkbox';

// The file names keep `cds-aichat` and `launcher`, but the elements they
// register are `<acme-aichat>` and `<acme-aichat-launcher>`. Every element
// the chat renders inside itself takes the `acme` prefix too.
import '../vendor/ai-chat-acme/ai-chat/web-components/cds-aichat/index.js';
import '../vendor/ai-chat-acme/ai-chat-components/components/launcher/index.js';

import {
  type BusEventViewChange,
  type BusEventViewPreChange,
  type ChatInstance,
  ViewType,
} from '../vendor/ai-chat-acme/ai-chat/aiChatEntry.js';
import { customSendMessage } from './customSendMessage';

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

@Component({
  selector: 'app-root',
  imports: [CheckboxModule],
  template: `
    <main class="host">
      <h1>Angular with a prefixed chat</h1>
      <!-- An Angular component, not a web component. No custom element named
           cds-checkbox exists on this page to take it over. -->
      <cds-checkbox [checked]="true">Angular checkbox</cds-checkbox>
    </main>
    <acme-aichat
      #chat
      [class]="floatClass()"
      (animationend)="onAnimationEnd($event)"></acme-aichat>
    <!-- The launcher renders only after the chat's first render, so a click
         always finds an instance to open. --hidden uses visibility: hidden,
         which also takes the launcher out of the tab order and the
         accessibility tree while the window is up. -->
    @if (instance()) {
      <acme-aichat-launcher
        [class]="
          phase() === 'closed'
            ? 'cds-aichat-launcher'
            : 'cds-aichat-launcher cds-aichat-launcher--hidden'
        "
        ai-enabled
        closed-label="Open chat"
        (acme-aichat-launcher-toggle)="open()"></acme-aichat-launcher>
    }
  `,
  styles: `
    .host {
      padding: 1rem;
    }
  `,
  // Lets the template use the chat's elements, which Angular doesn't know
  // about.
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class AppComponent implements AfterViewInit {
  @ViewChild('chat', { static: false })
  chat!: ElementRef;

  readonly phase = signal<FloatPhase>('closed');
  readonly instance = signal<ChatInstance | null>(null);
  private closingDone: (() => void) | null = null;

  floatClass() {
    return FLOAT_CLASSES[this.phase()];
  }

  ngAfterViewInit() {
    // An Angular attribute binding passes only strings, so set objects and
    // functions as element properties instead.
    const chat = this.chat.nativeElement;
    chat.messaging = {
      // Route each message through a local mock so the example runs with no
      // network. Replace it with a call to your backend.
      customSendMessage,
    };
    chat.onAfterRender = (instance: ChatInstance) => {
      this.instance.set(instance);
    };
    // The chat waits for the promise this returns before it closes, so its
    // contents stay in the window while the window animates out.
    chat.onViewPreChange = (event: BusEventViewPreChange) => {
      const closing =
        event.oldViewState.mainWindow && !event.newViewState.mainWindow;
      if (!closing || reducedMotion()) {
        return undefined;
      }
      this.phase.set('closing');
      return new Promise<void>((resolve) => {
        this.closingDone = resolve;
      });
    };
    // Passing onViewChange tells the chat that this component shows and
    // hides it, so it doesn't collapse itself while closed. The float classes
    // do it instead.
    chat.onViewChange = (event: BusEventViewChange) => {
      if (!event.newViewState.mainWindow) {
        this.phase.set('closed');
      } else {
        this.phase.set(reducedMotion() ? 'open' : 'opening');
      }
    };
  }

  open() {
    this.instance()?.changeView(ViewType.MAIN_WINDOW);
  }

  onAnimationEnd(event: AnimationEvent) {
    // Animations inside the chat bubble up too. Count only the window's own.
    if (event.target !== event.currentTarget) {
      return;
    }
    if (this.phase() === 'opening') {
      this.phase.set('open');
    } else if (this.phase() === 'closing') {
      this.closingDone?.();
      this.closingDone = null;
    }
  }
}
