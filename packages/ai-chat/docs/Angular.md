---
title: Using with Angular
---

## Overview

Angular renders the Carbon AI Chat web components directly. The [web component guide](./WebComponent.md) is your main reference. Its setup, config, {@link ChatUIInstance} API, and customization all apply. This page covers only what Angular adds: how to use the custom elements in a component, and how to run the chat under your own tag prefix if you also use `carbon-components-angular`.

> **Note**: For theming, layout, slots, and other shared settings, see [UI customization](./Customization.md).

## Installation

Install with `npm`:

```
npm install @carbon/ai-chat
```

Or with `yarn`:

```
yarn add @carbon/ai-chat
```

> **Note**: Install the required `peerDependencies`. See the [peer dependency changes](https://github.com/carbon-design-system/carbon-ai-chat/blob/main/docs/peer-dependency-changes.md) for additions, removals, and version updates across releases.

## Basic example

Add `CUSTOM_ELEMENTS_SCHEMA` so Angular accepts the chat's tags. Then import the web component and use it in your template. An Angular attribute binding passes only strings. So set objects, arrays, and functions as element properties through a `ViewChild`. Set `onBeforeRender` the same way to capture the {@link ChatUIInstance}:

```typescript
import {
  AfterViewInit,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { ChatUIInstance } from '@carbon/ai-chat';
import '@carbon/ai-chat/dist/es/web-components/cds-aichat-container/index.js';

@Component({
  selector: 'app-root',
  template: `<cds-aichat-container #chatContainer></cds-aichat-container>`,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class AppComponent implements AfterViewInit {
  @ViewChild('chatContainer', { static: false })
  chatContainer!: ElementRef;

  ngAfterViewInit() {
    const element = this.chatContainer.nativeElement;
    element.header = { title: 'My Assistant' };
    element.onBeforeRender = (instance: ChatUIInstance) => {
      // Call instance methods here.
    };
  }
}
```

This example uses the `cds-aichat-container` float layout. For custom sizing, use `cds-aichat-custom-element` ({@link CdsAiChatCustomElementAttributes}). Config options, the {@link ChatUIInstance} API, and response rendering work as the [web component guide](./WebComponent.md) describes.

## Use your own prefix alongside carbon-components-angular

`carbon-components-angular` renders its components under Carbon's `cds-*` tag names, such as `<cds-checkbox>`. The chat registers Carbon web components under the same names. On a page with both, the browser upgrades the Angular elements into the chat's web components. To avoid the clash, make a copy of the chat that uses your own tag prefix.

### Generate the prefixed build

`@carbon/ai-chat` ships a command that copies the chat, its parts, and Carbon's web components into one folder in your project. Every tag in the copy uses your prefix:

```sh
# Run from your Angular project root. The Angular example uses `acme`; choose your own prefix.
# Replaces ./vendor/ai-chat-acme and everything in it.
npx -p @carbon/ai-chat create-ai-chat-prefixed-build --prefix acme --out ./vendor/ai-chat-acme
```

- The prefix uses lowercase letters, digits, and hyphens, and starts with a letter. The command rejects `cds` and any prefix that starts with `cds-`.
- The copied files import React, Lit, and other packages. Install them as direct dependencies of your project. If the output folder can't reach one, the command stops and names the package and version to install.
- Renaming only the host tag doesn't help. The chat still renders Carbon's `cds-*` elements inside itself, so the whole tree needs the new prefix.

### Keep the generated folder current

Rerun the command after each `@carbon/ai-chat` upgrade. Choose one workflow:

| Workflow | Setup | Trade-off |
| --- | --- | --- |
| Regenerate from a script | Run the command from a package script, such as `postinstall`, or `prestart` and `prebuild`. Add `/vendor/` to `.gitignore`. | The copy always matches the installed version. Each install, or each start and build, runs the command. |
| Commit the folder | Run the command, then commit `vendor/`. After each upgrade, run it again and commit the result. | Installs and builds don't run the command. If you skip a rerun, the copy stays on the old version. |

For the first workflow, call the command by name in `package.json`. npm puts installed commands on the path for scripts. These are the Angular example's scripts:

```json
{
  "scripts": {
    "prefixed-build": "create-ai-chat-prefixed-build --prefix acme --out ./vendor/ai-chat-acme",
    "prestart": "npm run prefixed-build",
    "start": "vite",
    "prebuild": "npm run prefixed-build",
    "build": "vite build"
  }
}
```

The example runs the command before each start and build, because this repository builds the chat after `npm install`. In your app, you can run it on install instead: `"postinstall": "npm run prefixed-build"`. In an Angular CLI app, `start` and `build` run `ng serve` and `ng build`.

### Import the prefixed chat

Import the container entry from the generated folder, and use the prefixed tag in your template. The file name keeps `cds-aichat-container`; only the registered tag changes. This is the Angular example's `src/app.component.ts`. Its checkbox comes from `carbon-components-angular` and stays an Angular component:

```typescript
import {
  AfterViewInit,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { CheckboxModule } from 'carbon-components-angular/checkbox';

// This file is in src/, and the generated folder is at the project root.
import '../vendor/ai-chat-acme/ai-chat/web-components/cds-aichat-container/index.js';

import { customSendMessage } from './customSendMessage';

@Component({
  selector: 'app-root',
  imports: [CheckboxModule],
  template: `
    <main class="host">
      <h1>Angular with a prefixed chat</h1>
      <cds-checkbox [checked]="true">Angular checkbox</cds-checkbox>
    </main>
    <acme-aichat-container #chatContainer></acme-aichat-container>
  `,
  styles: `
    .host {
      padding: 1rem;
    }
  `,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class AppComponent implements AfterViewInit {
  @ViewChild('chatContainer', { static: false })
  chatContainer!: ElementRef;

  ngAfterViewInit() {
    this.chatContainer.nativeElement.messaging = {
      customSendMessage,
    };
  }
}
```

Import the chat's types and values from the generated `ai-chat/aiChatEntry.js`, not from `@carbon/ai-chat`. A value import from `@carbon/ai-chat` also loads the default build. In a dev server, that registers `<cds-aichat-container>` again and adds a second copy of the chat:

```typescript
// From the example's src/customSendMessage.ts. Relative to src/, like the import above.
import {
  type ChatUIInstance,
  type CustomSendMessageOptions,
  type MessageRequest,
  MessageResponseTypes,
} from '../vendor/ai-chat-acme/ai-chat/aiChatEntry.js';
```

Set other properties, or capture the {@link ChatUIInstance} with `onBeforeRender`, through the same `ViewChild`, as in the [basic example](#basic-example).

### What the prefix changes

| Takes your prefix | Stays the same |
| --- | --- |
| Tag names: `<cds-aichat-container>` becomes `<acme-aichat-container>`. | File names inside the generated folder. |
| DOM event names: `cds-aichat-…` becomes `acme-aichat-…`. | Properties, methods, and types. |
| Carbon class names: `cds--btn` becomes `acme--btn`. | `--cds-*` theme tokens. Keep your app's usual Carbon theme. |

> **Note**: 2.0.0 removed the `es-custom` build, a copy of the chat with a fixed `cds-custom-` prefix. The command doesn't accept that prefix, so choose your own and update any `cds-custom-aichat-*` tags and selectors.

## Related

- [Using as a Web component](./WebComponent.md) — the main guide; everything here builds on it.
- [UI customization](./Customization.md) — theming, layout, and other configuration.
- [Angular example](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/web-components/frameworks-angular): a runnable app with the prefixed chat beside `carbon-components-angular`.
