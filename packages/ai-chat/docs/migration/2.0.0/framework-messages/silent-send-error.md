---
title: A failed silent send no longer adds an error message
summary: Show your own notice from the send rejection or onError if your users need to see that a silent send failed.
issues: [3016]
items:
  - key: SendOptions.silent
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that send with `silent: true` and relied on the chat to show its error message (`errors_singleMessage`) when that send failed. In 1.x the chat added an `inline_error` response to the transcript, and to `state.messages`. In 2.0 it adds nothing, so a failed silent send leaves nothing on screen.

The rest is unchanged. The `send()` promise still rejects, {@link PublicConfig.onError} is still called with `MESSAGE_COMMUNICATION`, and `state.error` is still set. Screen reader users still hear "Your message failed to be sent". The same holds when a `pre:send` or `send` handler throws for a silent send. When `messaging.failTurn()` fails a silent send that has no response, the chat adds nothing either, and that send's promise rejects.

### What to do

Catch the rejection from `send()`, or handle `onError`, and show your own notice if your users need one. If your code looked for the `inline_error` response in `state.messages`, stop looking for it.
