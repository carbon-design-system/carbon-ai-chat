---
title: The fixed-prefix es-custom build is removed
summary: Generate a build with your own tag prefix by running the create-ai-chat-prefixed-build command, and import from it.
issues: [1887]
items:
  - key: '@carbon/ai-chat/es-custom'
    kind: import-path
    change: removed
    detection: runtime
  - key: '@carbon/ai-chat/dist/es-custom/*'
    kind: import-path
    change: removed
    detection: runtime
---

### Who is affected

Hosts that import from `es-custom` to get `cds-custom-` tag names, often to avoid a clash with another copy of Carbon web components on the page. 1.x shipped this build with one fixed prefix. 2.0.0 drops it and its `es-custom` type path.

A bundled build fails because the package no longer exports that path, and a TypeScript build can't find the types. A page that loads modules without a bundler fails when it runs.

### What to do

Run the prefix command that ships with `@carbon/ai-chat`. It copies the installed chat, its components, and their Carbon web components into a folder in your project, with your prefix on every tag: `npx -p @carbon/ai-chat create-ai-chat-prefixed-build --prefix acme --out ./vendor/ai-chat-acme`.

The command replaces the output folder on each run. Run it again after you upgrade the package, or as a step in your build. Run it with `--help` for every option.

Import the generated entry in place of the `es-custom` one. File names stay the same; tag names take your prefix. Types still come from `@carbon/ai-chat`.

### Before (1.x)

```ts
import '@carbon/ai-chat/dist/es-custom/web-components/cds-aichat-container/index.js';
```

```html
<cds-custom-aichat-container></cds-custom-aichat-container>
```

### After (2.0)

```ts
import './vendor/ai-chat-acme/ai-chat/web-components/cds-aichat-container/index.js';
```

```html
<acme-aichat-container></acme-aichat-container>
```
