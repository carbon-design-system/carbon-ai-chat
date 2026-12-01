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
 * Demonstrates: starting a standalone Angular app whose page holds both
 * `carbon-components-angular` and the chat.
 *
 * Start reading at: `./app.component.ts`.
 */

// The Carbon theme that `carbon-components-angular` expects. The chat keeps
// its styles in its own shadow roots and reads the same `--cds-*` tokens.
import '@carbon/styles/css/styles.min.css';

import { bootstrapApplication } from '@angular/platform-browser';

import { AppComponent } from './app.component';

bootstrapApplication(AppComponent).catch((error: unknown) => {
  console.error(error);
});
