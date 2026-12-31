---
title: The chat no longer registers the chat card element
summary: Import Carbon's card in your app and write cds-card in your user-defined responses.
issues: [1860]
items:
  - key: cds-aichat-card
    kind: element
    change: behavior
    detection: silent
---

### Who is affected

Hosts that write `<cds-aichat-card>` in a `user_defined` response without importing it. In 1.x the chat registered the element as a side effect, because its own cards used it. In 2.0.0 the chat draws its cards with Carbon's `cds-card` and stops registering `cds-aichat-card`. The browser then treats the tag as an unknown element: the content shows with no card around it, and nothing logs an error.

### What to do

Import Carbon's card from `@carbon/web-components` and write `cds-card` with its parts. Put the title in `cds-card-header` > `cds-card-title`, the content in `cds-card-body`, and buttons straight in `cds-card-footer`. See [Responses](../../../Responses.md) for a full example.

### Before (1.x)

```html
<cds-aichat-card>
  <div slot="body">
    <p>Unlock higher limits and priority support.</p>
  </div>
</cds-aichat-card>
```

### After (2.0)

```ts
import '@carbon/web-components/es/components/card/index.js';
```

```html
<cds-card>
  <cds-card-header>
    <cds-card-title>Upgrade to Pro</cds-card-title>
  </cds-card-header>
  <cds-card-body>
    <p>Unlock higher limits and priority support.</p>
  </cds-card-body>
</cds-card>
```
