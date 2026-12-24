---
title: Code block colors follow your page's Carbon tokens
summary: Set a Carbon theme on your page, or add --cds-color-scheme set to dark beside hand-set tokens, to get dark syntax colors in code blocks.
issues: [2815, 2811]
items:
  - key: --cds-syntax-*
    kind: css-property
    change: behavior
    detection: silent
---

### Who is affected

Hosts whose chat shows code blocks on a dark page. In 1.x, Chromium chose dark syntax colors from a theme marker. The chat set that marker from `injectCarbonTheme`, or from how dark your page's `--cds-background` was. Firefox and Safari ignored the marker. They showed dark syntax colors only from a forced theme or from syntax tokens on your page, and plain text otherwise.

In 2.0, every browser chooses the colors the same way:

1. It uses Carbon's `--cds-syntax-*` tokens, set on your page, an element around the chat, or the code block. Carbon's white, g10, g90, and g100 themes set them.
2. If none is set, it uses Carbon's dark syntax colors when the code block inherits `--cds-color-scheme: dark`, and the light ones otherwise. Your page's `color-scheme` doesn't change this.

Nothing warns you. If your dark page sets Carbon tokens by hand, without the syntax tokens or `--cds-color-scheme`, code blocks now show light syntax colors on a dark background in every browser.

Syntax tokens you set now apply in Chromium too. In 1.x, the code block replaced them with its own values there.

### What to do

Set a full Carbon theme on your page, as the [Theming](../../../Theming.md) guide shows. If you set Carbon tokens by hand on a dark page, add `--cds-color-scheme: dark` beside them, or set the `--cds-syntax-*` tokens you want. Set `--cds-chat-shell-background` too: the code block paints its surface with it, and it falls back to white.

### Before (1.x)

```css
/* Chromium chose dark syntax colors from this background alone. */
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
  /* The code block's surface. Without it, the surface stays white. */
  --cds-chat-shell-background: #262626;
  --cds-color-scheme: dark;
}
```
