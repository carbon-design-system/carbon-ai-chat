---
title: Panel text aligns to the start in right-to-left chats
summary: Check your custom panel content in a right-to-left chat in Chromium, where its text now aligns right as it already did in Firefox and Safari.
issues: [2815]
items:
  - key: ChatInstance.customPanels
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that show content through `customPanels` in a right-to-left chat, in Chromium-based browsers. In 1.x, Chromium aligned panel text to the end of each line, which is the left edge in a right-to-left chat. Firefox and Safari aligned it to the start, the right edge. In 2.0, every browser aligns it to the start.

### What to do

Nothing, unless your panel content relied on left-aligned text in Chromium. If it did, set `text-align` on that content.
