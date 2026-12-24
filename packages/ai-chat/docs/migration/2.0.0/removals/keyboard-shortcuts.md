---
title: The keyboard shortcut is removed
summary: Delete your keyboardShortcuts setting, since Tab and Shift+Tab already move focus between the message list and the input.
issues: [3285]
items:
  - key: keyboardShortcuts
    kind: config
    change: removed
    detection: silent
  - key: keyboardshortcuts
    kind: attribute
    element: cds-aichat-container
    change: removed
    detection: silent
  - key: keyboardshortcuts
    kind: attribute
    element: cds-aichat-custom-element
    change: removed
    detection: silent
  - key: KeyboardShortcuts
    kind: symbol
    change: removed
    detection: compile
  - key: ChatShortcutConfig
    kind: symbol
    change: removed
    detection: compile
  - key: input_keyboardShortcutAnnouncement
    kind: language-key
    change: removed
    detection: silent
  - key: messages_scrollHandleDetailed
    kind: language-key
    change: removed
    detection: silent
  - key: messages_scrollHandleEndDetailed
    kind: language-key
    change: removed
    detection: silent
---

### Who is affected

Hosts that turned on `keyboardShortcuts.messageFocusToggle`, a key (F6 by default) that moved focus between the message list and the input. The chat now ignores the setting and the key.

A TypeScript host gets a type error when it sets `keyboardShortcuts` in its config, imports `KeyboardShortcuts` or `ChatShortcutConfig`, or sets one of the removed keys in `strings`. Other hosts, and pages that set the `keyboardshortcuts` attribute, get no signal.

The removed language keys only showed while the shortcut was on: the announcement when the input first took focus, and the scroll handle labels that named the key. The scroll handles keep the labels they showed with the shortcut off, `messages_scrollHandleDetailedNoShortcut` and `messages_scrollHandleEndDetailedNoShortcut`.

### What to do

Delete the `keyboardShortcuts` setting or attribute, and any `strings` overrides for the removed keys. Nothing replaces them. Keyboard users press Tab and Shift+Tab to move between the message list and the input.

### Before (1.x)

```ts
import type { PublicConfig } from '@carbon/ai-chat';

const config: PublicConfig = {
  keyboardShortcuts: { messageFocusToggle: { isOn: true } },
};
```

### After (2.0)

```ts
import type { ChatUIConfig } from '@carbon/ai-chat';

const config: ChatUIConfig = {};
```
