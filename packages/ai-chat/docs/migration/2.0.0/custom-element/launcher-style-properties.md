---
title: The launcher's style properties are gone
summary: Style your own launcher instead, since only the two launcher position properties remain.
issues: [1959]
items:
  - key: --cds-aichat-launcher-default-size
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-extended-width
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-color-background
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-color-avatar
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-color-background-hover
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-color-background-active
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-color-focus-border
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-mobile-color-text
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-expanded-message-color-text
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-expanded-message-color-background
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-expanded-message-color-background-hover
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-expanded-message-color-background-active
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-launcher-expanded-message-color-focus-border
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-unread-indicator-color-background
    kind: css-property
    change: removed
    detection: silent
  - key: --cds-aichat-unread-indicator-color-text
    kind: css-property
    change: removed
    detection: silent
---

### Who is affected

Hosts that set a launcher or unread-indicator color or size in their own CSS, or through `layout.customProperties`. The value now does nothing, with no warning.

Two properties stay: `--cds-aichat-launcher-position-bottom` and `--cds-aichat-launcher-position-right`. `css/chat-launcher-layout.css` reads them. Set them in CSS on your page. A value set inside the chat never reaches a launcher your page renders.

### What to do

Style the launcher you render. `cds-aichat-launcher` takes its colors from Carbon's button tokens, such as `--cds-button-primary`. Set those on it or on a parent.

### Before (1.x)

```css
/* 1.x */
:root {
  --cds-aichat-launcher-color-background: #0f62fe;
}
```

### After (2.0)

```css
cds-aichat-launcher {
  --cds-button-primary: #0f62fe;
}
```
