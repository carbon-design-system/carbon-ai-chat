---
title: A message without an output object is reported, not shown as an error
summary: Give every message an output object, and handle the new RENDER report to onError for a message that has none.
issues: [3016]
items:
  - key: MessageResponse.output
    kind: symbol
    change: behavior
    detection: runtime
---

### Who is affected

Hosts that call `addMessage`, or end a chunk stream with a `final_response`, whose `output` is missing, `undefined`, `null`, or not an object.

In 1.x the chat showed its error message (`errors_singleMessage`) in place of such a message. It added that error as its own response, so `pre:receive` and `receive` fired twice: once for your message, and once for the error. A `null` or other non-object `output` threw inside the chat instead, and nothing showed.

In 2.0 the chat adds nothing to the transcript for that message. It logs one console error, and calls {@link PublicConfig.onError} with `RENDER`. The report's `otherData` holds `messageID`, `missing: ['output']`, and the message as you sent it. `state.error` and `status` don't change. `pre:receive` and `receive` each fire once, for your message only. If a chunk stream ends this way, the items it streamed are marked complete, so they no longer look like they are still streaming.

An empty `output`, `{}`, is now accepted. It adds a message with nothing to draw. In 1.x it threw.

### What to do

Give every message an `output` object, even an empty one: `{ generic: [] }`. If your `onError` handler treats every `RENDER` report as an item that failed to draw, check for `missing` containing `'output'`.
