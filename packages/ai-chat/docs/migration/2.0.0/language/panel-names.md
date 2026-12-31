---
title: Panels use new names for screen readers
summary: Translate aria_historyPanel and panel_shown, and stop using aria_catastrophicErrorPanel to name the error panel.
issues: [2966]
items:
  - key: aria_historyRegion
    kind: language-key
    change: behavior
    detection: silent
  - key: panel_opened
    kind: language-key
    change: behavior
    detection: silent
  - key: aria_catastrophicErrorPanel
    kind: language-key
    change: behavior
    detection: silent
---

### Who is affected

Hosts that translate the chat's strings or change them, and tests that find a panel by its name. Nothing warns you. Until you add the new keys, screen readers get them in English.

- The history panel takes its name from a new key, `aria_historyPanel`. In 1.x it used `aria_historyRegion`.
- When a panel closes and shows the one under it, the chat announces a new key, `panel_shown`, with that panel's name. In 1.x it announced `panel_opened`.
- The error panel takes its name from its title. In most browsers, `aria_catastrophicErrorPanel` no longer names it.

### What to do

Add both new keys wherever you set the chat's strings. Keep `{panelName}` in `panel_shown`, since the chat puts the panel's name there. To change the error panel's name, change its title.

### After (2.0)

```ts
const strings = {
  aria_historyPanel: 'Historique des conversations',
  panel_shown: '{panelName} affiché',
};
```
