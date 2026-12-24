---
title: The request-cancelled notice is drawn from the request
summary: Read and save history.cancelled on the request instead of the system message the chat used to add, and drop any saved 1.x notice.
issues: [3016]
items:
  - key: messages_requestCancelled
    kind: language-key
    change: behavior
    detection: silent
---

### Who is affected

Hosts that read, save, or style the "Request cancelled" notice.

In 1.x a stop or restart before a reply added a `system` response titled with `messages_requestCancelled` to `state.messages`. It was saved and reloaded like any other response.

In 2.0 the chat adds no response. It sets {@link MessageRequestHistory.cancelled} to `true` on the request instead, and draws the notice directly below that request. The key still sets its text.

Three other changes come with it:

- The chat sets the flag, and draws the notice, only when nothing came back yet. A stop after a reply arrived, finished or still streaming, leaves the request unmarked. Mark a stopped reply with `stream_stopped` instead.
- A silent request never gets the flag or the notice.
- After a live stop by the user, the chat announces the notice to screen readers once. A restart, a cleared chat, and a reloaded transcript announce nothing.

### What to do

- Save `history.cancelled` with the request, and return it from `customLoadHistory`, so a reloaded transcript shows the notice again.
- If your code looked for the `system` response in `state.messages` or `state.messageItems`, read `history.cancelled` on the request instead.
- If you saved 1.x transcripts that hold the `system` response, drop it when you load them. The chat draws a saved one as an ordinary response, in the language it was saved in. If the request also has the flag, both show.
- If your CSS or tests selected the notice as a response, update them. It is no longer inside a response's wrapper.
