---
title: The node10 type paths for the chat elements are gone
summary: Import element types from the package root or the es entry paths, or move to node16 or bundler resolution.
issues: [1535]
items:
  - key: '@carbon/ai-chat/web-components/cds-aichat-custom-element'
    kind: import-path
    change: removed
    detection: compile
  - key: '@carbon/ai-chat/web-components/cds-aichat-container'
    kind: import-path
    change: removed
    detection: compile
---

### Who is affected

TypeScript hosts on `moduleResolution: node10`, also called `node`, that import types from `@carbon/ai-chat/web-components/cds-aichat-custom-element` or `@carbon/ai-chat/web-components/cds-aichat-container`. These paths only ever gave types. No module sits behind them, so a page could not load them, and node16 and bundler resolution never read them. The type check fails with "Cannot find module".

### What to do

Import the types from the package root. To register the element, import its entry from `es/`:

```ts
import type { CdsAiChatAttributes, ChatInstance } from '@carbon/ai-chat';
import '@carbon/ai-chat/es/web-components/cds-aichat/index.js';
```

TypeScript 6 deprecates node10. Moving to `node16` or `bundler` resolution also lets TypeScript read the package's export map.

### Before (1.x)

```ts
import type { ChatInstance } from '@carbon/ai-chat/web-components/cds-aichat-custom-element';
```

### After (2.0)

```ts
import type { ChatInstance } from '@carbon/ai-chat';
```
