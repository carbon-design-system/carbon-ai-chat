---
title: Silent custom responses no longer add a slot to the custom element
summary: Most hosts change nothing; if your code read assignedSlot or listened for slotchange on the element's children, stop expecting a slot after a silent item.
issues: [3076]
items:
  - key: user_defined.silent
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that use `cds-aichat-custom-element` without `renderUserDefinedResponse`, send custom responses (`user_defined` items) with `silent: true`, and put children with no `slot` attribute inside the element. Nothing warns about this change.

### What changed

In 1.x, the first silent item made the element add an unnamed slot to its shadow root. Every child of the element with no `slot` attribute was assigned to that slot, and the slot fired `slotchange`. The chat didn't show those children.

In 2.0, a silent item adds no slot. Children with no `slot` attribute stay unassigned, and no `slotchange` fires. Items that aren't silent still get a slot named in their `userDefinedResponse` or `chunk:userDefinedResponse` event, as before.

`cds-aichat-container` and the React components never did this, so nothing changes for them.

### What to do

Nothing, unless your code read `assignedSlot` on those children or listened for `slotchange` inside the element. Remove that code. To show content in a response, send a `user_defined` item that isn't silent and render it from `renderUserDefinedResponse` or under the event's `slot`.
