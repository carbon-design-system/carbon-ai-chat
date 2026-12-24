---
title: Launcher strings are gone from the language pack
summary: Remove these keys from your strings, and label your own launcher yourself.
issues: [1959]
items:
  - key: launcher_isClosed
    kind: language-key
    change: removed
    detection: silent
  - key: launcher_desktopGreeting
    kind: language-key
    change: removed
    detection: silent
  - key: launcher_mobileGreeting
    kind: language-key
    change: removed
    detection: silent
  - key: launcher_ariaIsExpanded
    kind: language-key
    change: removed
    detection: silent
  - key: launcher_closeButton
    kind: language-key
    change: removed
    detection: silent
  - key: icon_ariaUnreadMessages
    kind: language-key
    change: removed
    detection: silent
---

### Who is affected

Hosts that translate or override these strings with `strings`. A TypeScript host that writes one in a `strings` literal gets a type error. Other hosts get no signal: the chat ignores the key.

### What to do

Delete these keys from your overrides. Give your own launcher its accessible name, such as `closedLabel` in React or `closed-label` on `cds-aichat-launcher`.

`launcher_isOpen` stays. It labels the chat header's close button.
