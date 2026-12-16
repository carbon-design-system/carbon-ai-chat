---
title: A panel opened from a message shows the message as it is now
summary: Expect an open panel to change when you update the message it came from, and stop reopening it to show new content.
issues: [2825]
items:
  - key: ButtonItem.panel
    kind: symbol
    change: behavior
    detection: silent
  - key: IFrameItem
    kind: symbol
    change: behavior
    detection: silent
  - key: ConversationalSearchItem.citations
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that update a message with `upsertMessage` or by streaming while a user has a panel open from it. Three panels open from a message:

- The panel a `show_panel` button opens.
- The iframe panel an iframe preview card opens.
- The source panel an expandable citation card opens.

Nothing warns you. Your code still compiles and runs.

### What changed

In 1.x, a panel kept a copy of the item it opened from. Updates to the message reached the children already in the panel, but nothing else: a new title, frame setting, body item, or footer button didn't show until the user opened the panel again. The iframe panel kept its first page, and the source panel kept its first citation and search result.

In 2.0, an open panel follows its item. When you update the message, the panel shows the item's current content:

- **A `show_panel` button's panel** shows its current `panel` settings, including the title, and its current body and footer. Items you add show up, and items you remove or move out of the panel leave it.
- **The iframe panel** shows the item's current `title` and loads its current `source`.
- **The source panel** shows the citation's current text and the search result it now points to. It finds the citation by its position in `citations`.

A panel also follows its item while another panel covers it, so it shows the current content when the cover closes.

Removing the panel's message, with `removeMessages`, now closes the panel, and focus moves to the chat's input. In 1.x the panel stayed open: the iframe and source panels kept what they showed, and a `show_panel` button's panel went blank. Removing only the item, with an update that keeps the message, has the same result as in 1.x.

### What to do

- If you closed and reopened a panel to show new content, stop: update the message, and the open panel changes with it.
- If a panel should keep what it first showed, don't change that item while the panel is open. Add a new item for the new content instead.
- If you remove a message and add a new one in its place, the panel closes. Update the message with `upsertMessage` instead to keep the panel open.
- Keep citations in the same order when you update a message, or the source panel follows whichever citation now has that position.
