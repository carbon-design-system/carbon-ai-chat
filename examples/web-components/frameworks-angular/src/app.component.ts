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
 * that copy to `vendor/ai-chat-acme/` before each start and build.
 *
 * APIs exercised:
 *   - `<acme-aichat-container>` (the prefixed `<cds-aichat-container>`)
 *   - `PublicConfig.messaging.customSendMessage` (see `./customSendMessage.ts`)
 *   - `<cds-checkbox>` from `carbon-components-angular`
 *
 * Start reading at: the imports and the `template` below.
 */

import {
  AfterViewInit,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CheckboxModule } from 'carbon-components-angular/checkbox';

// The file name keeps `cds-aichat-container`, but the element it registers
// is `<acme-aichat-container>`. Every element the chat renders inside itself
// takes the `acme` prefix too.
import '../vendor/ai-chat-acme/ai-chat/web-components/cds-aichat-container/index.js';

import { customSendMessage } from './customSendMessage';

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
    <acme-aichat-container #chatContainer></acme-aichat-container>
  `,
  styles: `
    .host {
      padding: 1rem;
    }
  `,
  // Lets the template use `<acme-aichat-container>`, which Angular doesn't
  // know about.
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class AppComponent implements AfterViewInit {
  @ViewChild('chatContainer', { static: false })
  chatContainer!: ElementRef;

  ngAfterViewInit() {
    // An Angular attribute binding passes only strings, so set the object
    // as an element property instead.
    this.chatContainer.nativeElement.messaging = {
      // Route each message through a local mock so the example runs with no
      // network. Replace it with a call to your backend.
      customSendMessage,
    };
  }
}
