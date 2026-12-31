---
title: Escape closes a header-free panel that a message opens
summary: Call preventDefault() on Escape in your panel content when it uses the key itself.
issues: [3133]
items:
  - key: MessageItemPanelInfo.show_header
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts whose messages open a panel with `show_header: false`. In 1.x, Escape did nothing in that panel, and the key press reached your page. In 2.0, Escape closes the panel, and your page doesn't get the key press.

This matters most when your user-defined content uses Escape itself, for example to close a menu. The same key press now closes the whole panel.

### What to do

In your content, call `preventDefault()` on the `keydown` you handle. The panel then stays open.

### After (2.0)

```ts
menu.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault();
    closeMenu();
  }
});
```
