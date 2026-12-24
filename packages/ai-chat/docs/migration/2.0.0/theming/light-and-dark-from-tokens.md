---
title: The chat picks light or dark from your tokens and sets no layer of its own
summary: Set a Carbon theme where the chat sits, or add --cds-color-scheme set to dark beside hand-set tokens. Color layers through the -01 tokens.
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

Hosts on a dark page that set Carbon tokens by hand or set none, and hosts on Carbon's g10 theme, which made the chat's layers step up a level.

In 1.x, the chat guessed light or dark for its art and its dark scrollbar from how dark `--cds-background` was where the chat sat, checked about once a second. With no Carbon tokens, it read the page's painted background. In 2.0, it reads `--cds-color-scheme` where the chat renders: `dark` gives the dark art and scrollbar, and anything else gives the light ones. Carbon's themes and zone classes set it.

In 1.x, the chat also wrapped itself in a Carbon layer. The layer set the layer tokens, such as `--cds-layer`, `--cds-field`, and the `--cds-border-*` tokens, from your first-layer tokens, such as `--cds-layer-01`. In 2.0, the chat sets no layer of its own, but it still sets those tokens from your first-layer tokens, or from Carbon's first-layer values where you set none. Layered surfaces no longer step with the theme. As in 1.x, a `--cds-layer` or `--cds-field` you set yourself on an element around the chat doesn't reach it.

Nothing warns you. What you see:

- The white, g90, or g100 Carbon theme on your page looks the same as before.
- On the g10 theme, layered surfaces such as fields now use the first-layer tokens (`#ffffff`), not the second-layer ones (`#f4f4f4`).
- A theme change now reaches the art in the same frame, with no delay.
- A light page with no Carbon CSS looks the same as before. A dark page with no Carbon tokens now gets light art and the browser's own scrollbar.
- A dark page with hand-set tokens and no `--cds-color-scheme` now gets light art and the browser's own scrollbar.

### What to do

Set a full Carbon theme on your page, on an element around the chat, or on the chat's element, as the [Theming](../../../Theming.md) guide shows. If you set Carbon tokens by hand, or none, on a dark page, add `--cds-color-scheme: dark`. To color the chat's layers, use a Carbon theme or set the first-layer tokens, such as `--cds-layer-01`, `--cds-field-01`, and `--cds-border-subtle-00`, as in 1.x.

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
