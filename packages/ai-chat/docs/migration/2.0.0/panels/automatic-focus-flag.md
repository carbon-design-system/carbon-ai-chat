---
title: Turning off automatic focus affects only the page-load open
summary: Expect focus to move on every open after page load, and call requestFocus whenever you want focus in the chat.
issues: [2966, 3063]
items:
  - key: shouldTakeFocusIfOpensAutomatically
    kind: config
    change: behavior
    detection: silent
    aliases: [should-take-focus-if-opens-automatically]
---

### Who is affected

Hosts that set `shouldTakeFocusIfOpensAutomatically` to false. In 1.x it stopped every focus move the chat made, and made {@link ChatInstance.requestFocus} return false. Now it applies only while the chat loads: the open from `openChatByDefault` or a restored session, a `changeView` call made before that open finishes, and the welcome message or agent reconnect that load sends.

After the load, the chat moves focus as it does by default:

| Change | Where focus goes |
| --- | --- |
| A `changeView` call or the launcher opens the chat | The input, or the open panel on top |
| A panel opens, including the error panel | Into the panel |
| A panel closes | Back to the control that opened it |
| A preview card opens the workspace | Into the workspace, beside the messages or over them |
| Your code opens the workspace | Covering the chat, into the workspace if focus was in the chat. Beside the messages, nowhere, unless you pass `focus: true` to `open()` |
| The workspace closes with focus inside it | Back to what had focus when it opened |
| The home screen's return button | The input |
| `requestFocus()` | The input, or the open panel on top |

Some changes now take no focus, whatever the setting:

- A chat that is still open when you show it again after hiding it, for example with React `<Activity>`, Suspense, or `hidden`.
- A chat that a new mount takes over, when the chat is reused across mounts.

Panels now take focus on a phone. The input still doesn't.

### What to do

When a user's action in your own content opens the workspace, such as a button in a `user_defined` response, pass `focus: true` to the workspace panel's `open()`, as in {@link WorkspaceCustomPanelOpenOptions.focus}. Beside the messages, focus then moves into the workspace, as it does from a preview card.

Nothing else, if you set the flag to keep the chat from taking focus on page load. If you used it to keep focus on your page at all times, focus your own control after the change instead, for example in a `view:change` handler.
