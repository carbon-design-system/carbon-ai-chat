---
title: Package files moved out of the dist folder
summary: Import from @carbon/ai-chat/es/ and point file paths at the es, scss, or css folder at the package root.
issues: [3114, 1535]
items:
  - key: '@carbon/ai-chat/dist/es/*'
    kind: import-path
    change: renamed
    replacement: ['@carbon/ai-chat/es/*']
    detection: runtime
  - key: '@carbon/ai-chat/dist/types/*'
    kind: import-path
    change: renamed
    replacement: ['@carbon/ai-chat/es/*']
    detection: compile
  - key: '@carbon/ai-chat/dist/scss/*'
    kind: import-path
    change: renamed
    replacement: ['@carbon/ai-chat/scss/*']
    detection: compile
  - key: '@carbon/ai-chat/dist/css/*'
    kind: import-path
    change: renamed
    replacement: ['@carbon/ai-chat/css/*']
    detection: runtime
---

### Who is affected

Hosts that import from `@carbon/ai-chat/dist/es/`, or that name a file inside the package. That covers CDN URLs, bundler aliases, Sass load paths, TypeScript `paths`, copy scripts, and tools that read module paths from `custom-elements.json`. Search your code and build files for `@carbon/ai-chat/dist/`, and for versioned CDN paths such as `@carbon/ai-chat@1/dist/`.

1.x built the package into a `dist` folder. 2.0.0 puts modules in `es`, Sass in `scss`, and CSS in `css`, all at the package root. Each module in `es` has its type file beside it, so `dist/types` is gone too.

Imports of `@carbon/ai-chat`, `@carbon/ai-chat/server`, and paths under `@carbon/ai-chat/es/`, `@carbon/ai-chat/scss/`, or `@carbon/ai-chat/css/` keep working. `@carbon/ai-chat/dist/es/` still resolves through the export map. Tools that skip the export map, such as TypeScript's `node10` resolution and older bundlers, read `dist/es/` from disk, so it already fails for them.

A bundled build or a Sass build fails on a moved path. A page that loads files without a bundler, or links a CSS file from a CDN, fails when it runs.

### What to do

Replace `dist/es/` with `es/`, `dist/scss/` with `scss/`, and `dist/css/` with `css/`. Point type paths at the `.d.ts` file beside each module in `es`, in place of `dist/types/`.

Deep imports are supported only for the entry points, such as `es/web-components/cds-aichat-container/index.js`, and the public type modules under `es/types/`. Other `es/…` modules are internal and can change in any release.

A Sass load path that includes `node_modules` now reaches the chat's partials, as in `@use '@carbon/ai-chat/scss/chat-theme';`.

### Before (1.x)

```ts
import '@carbon/ai-chat/dist/es/web-components/cds-aichat-container/index.js';
```

```html
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/npm/@carbon/ai-chat@1/dist/css/chat-float-layout.css" />
```

### After (2.0)

```ts
import '@carbon/ai-chat/es/web-components/cds-aichat-container/index.js';
```

```html
<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/npm/@carbon/ai-chat@2/css/chat-float-layout.css" />
```
