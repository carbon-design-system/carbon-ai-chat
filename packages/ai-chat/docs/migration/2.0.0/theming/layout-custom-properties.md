---
title: Layout custom properties move to CSS
summary: Set each layout.customProperties value as a CSS custom property on the chat's element or an element that contains it.
issues: [1792]
items:
  - key: layout.customProperties
    kind: config
    change: removed
    detection: silent
---

### Who is affected

Hosts that pass `customProperties` inside `layout`, in config, a React prop, a property, or the `layout` JSON attribute. A TypeScript host that writes it in a config literal gets a type error. Other hosts get no signal: the values stop applying.

### What to do

Turn each key into a CSS custom property. A bare key becomes `--cds-aichat-<key>`. A key that starts with `$` becomes `--cds-<key without the $>`. Set them on the chat's element or an element that contains it; they inherit into the chat.

1.x accepted only hex colors for `$` keys. CSS has no such limit.

If you still call `updateCSSVariables` from before 1.0, the same CSS replaces it.

### Before (1.x)

```ts
const config: PublicConfig = {
  layout: {
    customProperties: { width: '420px', '$button-primary': '#1a1a2e' },
  },
};
```

### After (2.0)

```css
/* The chat's element. An element that contains the chat works too. */
cds-aichat-container,
cds-aichat-custom-element {
  --cds-aichat-width: 420px;
  --cds-button-primary: #1a1a2e;
}
```
