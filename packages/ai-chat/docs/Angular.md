---
title: Using with Angular
---

## Overview

Angular renders the Carbon AI Chat web components directly. The [web component guide](./WebComponent.md) is your main reference. Its setup, config, {@link ChatInstance} API, and customization all apply. This page covers only what Angular adds: how to use the custom elements in a component, and how to run the chat under your own tag prefix if you also use `carbon-components-angular`.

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

Add `CUSTOM_ELEMENTS_SCHEMA` so Angular accepts the chat's tags. Then import the web component and use it in your template. An Angular attribute binding passes only strings. So set objects, arrays, and functions as element properties through a `ViewChild`. Set `onBeforeRender` the same way to capture the {@link ChatInstance}:

```typescript
import {
  AfterViewInit,
  Component,
  CUSTOM_ELEMENTS_SCHEMA,
  ElementRef,
  ViewChild,
} from '@angular/core';
import { ChatInstance } from '@carbon/ai-chat';
import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';

@Component({
  selector: 'app-root',
  template: `<cds-aichat #chat class="my-chat"></cds-aichat>`,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class AppComponent implements AfterViewInit {
  @ViewChild('chat', { static: false }) chat!: ElementRef;

  ngAfterViewInit() {
    const element = this.chat.nativeElement;
    // The chat starts closed unless you set this.
    element.openChatByDefault = true;
    element.header = { title: 'My Assistant' };
    element.onBeforeRender = (instance: ChatInstance) => {
      // Call instance methods here.
    };
  }
}
```

Size `cds-aichat` with your own CSS, as with any element ({@link CdsAiChatAttributes}). For a floating window, see [Floating layout](./Layout.md#floating-layout). Everything else works just as the [web component guide](./WebComponent.md) describes: configuration options, the {@link ChatInstance} API, and response rendering.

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

Import the `cds-aichat` and launcher entries from the generated folder, and use the prefixed tags in your template. The file names keep `cds-aichat` and `launcher`; only the registered tags change. The chat has no launcher of its own, so the component renders one and switches the [float layout classes](./Layout.md#floating-layout) as the chat opens and closes. This is the Angular example's `src/app.component.ts`. Its checkbox comes from `carbon-components-angular` and stays an Angular component:

```typescript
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
```

Import the chat's types and values from the generated `ai-chat/aiChatEntry.js`, not from `@carbon/ai-chat`. A value import from `@carbon/ai-chat` also loads the default build. In a dev server, that registers `<cds-aichat>` again and adds a second copy of the chat:

```typescript
// From the example's src/customSendMessage.ts. Relative to src/, like the import above.
import {
  type ChatInstance,
  type CustomSendMessageOptions,
  type MessageRequest,
  MessageResponseTypes,
} from '../vendor/ai-chat-acme/ai-chat/aiChatEntry.js';
```

Set other properties, or capture the {@link ChatInstance} with `onBeforeRender`, through the same `ViewChild`, as in the [basic example](#basic-example).

### What the prefix changes

| Takes your prefix | Stays the same |
| --- | --- |
| Tag names: `<cds-aichat>` becomes `<acme-aichat>`. | File names inside the generated folder. |
| DOM event names: `cds-aichat-…` becomes `acme-aichat-…`. | Properties, methods, and types. |
| Carbon class names: `cds--btn` becomes `acme--btn`. | `--cds-*` theme tokens. Keep your app's usual Carbon theme. |

> **Note**: 2.0.0 removed the `es-custom` build, a copy of the chat with a fixed `cds-custom-` prefix. The command doesn't accept that prefix, so choose your own and update any `cds-custom-aichat-*` tags and selectors.

## Related

- [Using as a Web component](./WebComponent.md) — the main guide; everything here builds on it.
- [UI customization](./Customization.md) — theming, layout, and other configuration.
- [Angular example](https://github.com/carbon-design-system/carbon-ai-chat/tree/next/examples/web-components/frameworks-angular): a runnable app with the prefixed chat beside `carbon-components-angular`.
