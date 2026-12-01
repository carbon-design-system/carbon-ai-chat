---
title: Generated chunk files are no longer importable
summary: Import the package root, the server entry, or a web component entry in place of a chunk file.
issues: [1880, 1881]
items:
  - key: '@carbon/ai-chat/dist/es/chat.*.js'
    kind: import-path
    change: removed
    detection: runtime
---

### Who is affected

Hosts that import a `chat.<name>.js` file from `@carbon/ai-chat/dist/es/`. 1.x built its code into these chunks. 2.0.0 ships one file per source file, so the chunks are gone. Search your code for `dist/es/chat.` to find them.

A bundled build fails because the file is gone. A page that loads files without a bundler fails when it runs.

### What to do

Import from a public entry:

- `@carbon/ai-chat` for components, types, and utilities.
- `@carbon/ai-chat/server` for server code.
- `@carbon/ai-chat/dist/es/web-components/cds-aichat-container/index.js` for the float tag.
- `@carbon/ai-chat/dist/es/web-components/cds-aichat-custom-element/index.js` for the custom element tag.

### Before (1.x)

```ts
// A chunk file. Its name can change in any build.
import '@carbon/ai-chat/dist/es/chat.cds-aichat-container.js';
```

### After (2.0)

```ts
import '@carbon/ai-chat/dist/es/web-components/cds-aichat-container/index.js';
```
