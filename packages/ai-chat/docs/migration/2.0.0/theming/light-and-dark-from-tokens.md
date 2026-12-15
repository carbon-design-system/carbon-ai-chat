---
title: The chat picks light or dark from your tokens and sets no layer of its own
summary: Set a Carbon theme where the chat sits, or add --cds-color-scheme set to dark and the layer tokens beside hand-set tokens.
issues: [1792]
items:
  - key: --cds-background
    kind: css-property
    change: behavior
    detection: silent
  - key: --cds-layer
    kind: css-property
    change: behavior
    detection: silent
---

### Who is affected

Hosts on a dark page that set Carbon tokens by hand or set none, hosts that place the chat inside their own Carbon layer, and hosts that set only the `-01` layer tokens on a wrapper, on top of Carbon's CSS.

In 1.x, the chat guessed light or dark for its art and its dark scrollbar from how dark `--cds-background` was where the chat sat, checked about once a second. With no Carbon tokens, it read the page's painted background. In 2.0, it reads `--cds-color-scheme` where the chat renders: `dark` gives the dark art and scrollbar, and anything else gives the light ones. Carbon's themes and zone classes set it.

In 1.x, the chat also wrapped itself in a Carbon layer, which reset the layer tokens to the first layer. In 2.0, it sets no layer of its own. It uses your layer tokens, such as `--cds-layer`, `--cds-field`, and the `--cds-border-*` tokens, as they reach it, and Carbon's first-layer values for any you don't set.

Nothing warns you. What you see:

- A light or dark Carbon theme on your page looks the same as before.
- A theme change now reaches the art in the same frame, with no delay.
- A chat placed inside your own Carbon layer now takes that layer's colors. In 1.x, it reset to the first layer.
- A light page with no Carbon CSS looks the same as before. A dark page with no Carbon tokens now gets light art and the browser's own scrollbar.
- A dark page with hand-set tokens and no `--cds-color-scheme` now gets light art and the browser's own scrollbar.
- A page that sets only the `-01` layer tokens on a wrapper, on top of Carbon's CSS, now gets the light layer values Carbon's CSS sets on `:root`, so a dark wrapper gets light fields and cards.

### What to do

Set a full Carbon theme on your page, on an element around the chat, or on the chat's element, as the [Theming](../../../Theming.md) guide shows. If you set Carbon tokens by hand, or none, on a dark page, add `--cds-color-scheme: dark`. If you set the `-01` layer tokens by hand on a wrapper, also set `--cds-layer`, `--cds-field`, and the `--cds-border-*` tokens, or use Carbon's `theme()` mixin or a zone class, which set them.

### Before (1.x)

```css
/* The chat guessed dark art from this background alone. */
:root {
  --cds-background: #161616;
  --cds-text-primary: #f4f4f4;
}
```

### After (2.0)

```css
:root {
  --cds-background: #161616;
  --cds-text-primary: #f4f4f4;
  --cds-color-scheme: dark;
}
```
