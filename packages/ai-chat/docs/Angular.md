---
title: Using with Angular
---

## Overview

Angular renders the Carbon AI Chat web components directly. The [web component guide](./WebComponent.md) is your main reference. Its setup, configuration, {@link ChatInstance} API, and customization all apply unchanged. This page covers only what Angular adds. You register the elements. If you use `carbon-angular-components`, you also build the chat with your own tag prefix.

> **Note**: This page covers only what's specific to Angular. For theming, layout, slotting your own content, and the rest of the shared configuration, see [UI customization](./Customization.md).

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

Register the elements with `CUSTOM_ELEMENTS_SCHEMA`. Then import the web component and use it in your template. Angular attribute binding passes only strings. So set objects, arrays, and functions as element properties through a `ViewChild`. Set `onBeforeRender` the same way to capture the {@link ChatInstance}:

```typescript
import {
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
export class AppComponent {
  @ViewChild('chat', { static: false }) chat!: ElementRef;

  ngAfterViewInit() {
    const element = this.chat.nativeElement;
    element.header = { title: 'My Assistant' };
    element.onBeforeRender = (instance: ChatInstance) => {
      // Call instance methods here.
    };
  }
}
```

Size `cds-aichat` with your own CSS, as with any element ({@link CdsAiChatAttributes}). For a floating window, see [Floating layout](./Layout.md#floating-layout). Everything else works just as the [web component guide](./WebComponent.md) describes: configuration options, the {@link ChatInstance} API, and response rendering.

## Using alongside carbon-angular-components

`@carbon/ai-chat` builds on `@carbon/web-components`. So does `carbon-angular-components`, and their shared `cds-` tag names clash on one page. To avoid the clash, make a copy of the chat with your own tag prefix, and import the chat from that copy. The [build-time prefix guide](https://github.com/carbon-design-system/carbon-ai-chat/blob/main/docs/prefix-build.md) shows the command:

```typescript
import { Component, CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import './vendor/chat-acme/ai-chat/web-components/cds-aichat/index.js';

@Component({
  selector: 'app-root',
  template: `<acme-aichat class="my-chat"></acme-aichat>`,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
})
export class AppComponent {}
```

The components, properties, and types match the regular build. Only the import paths and the tag names change.

## Related

- [Using as a Web component](./WebComponent.md) — the main guide; everything here builds on it.
- [UI customization](./Customization.md) — theming, layout, and other configuration.
