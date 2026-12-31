---
title: The chat waits for the disclaimer before it loads
summary: Expect customLoadHistory, an agent reconnect, the welcome request, and your own sends and agent starts only after the user accepts the disclaimer.
issues: [2893]
items:
  - key: disclaimer.isOn
    kind: config
    change: behavior
    detection: silent
---

### Who is affected

Hosts that turn the disclaimer on. In 1.x the chat loaded as soon as its window opened, while the disclaimer still showed. It called `customLoadHistory`, reconnected a saved human agent chat, and sent its welcome request to `customSendMessage`.

In 2.0.0 the chat does none of that until the user accepts. Then it loads as usual. If the user never accepts, it never loads.

Calls from your own code wait too. If you call `messaging.send` or `serviceDesk.startConversation()` before the user accepts, the call waits, and its promise stays pending. When the user accepts, the calls start in the order you made them, as if you made them then. A send made first takes the welcome request's place, as in 1.x. If the user never accepts, the promises never settle. Calls you make while your `disclaimerAccepted` handlers run don't wait.

A restart or a removal while calls wait ends them as it ends other calls. A send resolves without being sent. `startConversation()` rejects. A chat kept for a remount isn't removed yet: its calls wait for the next mount, and end if the grace window runs out.

An acceptance the chat already has counts, such as one you restore through `persistedState.initialState`. The disclaimer doesn't show, and the chat loads when it opens.

### What to do

- If your code waits for history, a reconnect, or the welcome reply when the chat opens, start that work when the user accepts, or from the event that the result brings.
- Don't let a call you make before the user accepts block other work: its promise can stay pending for as long as the disclaimer shows.
- To act on consent before the chat loads, such as recording it, listen for `disclaimerAccepted`. The chat waits for your handlers before it loads. If a handler returns a promise that never settles, the chat never loads, so give slow work its own time limit.
