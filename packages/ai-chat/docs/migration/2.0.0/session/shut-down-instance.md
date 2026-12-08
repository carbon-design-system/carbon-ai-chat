---
title: A shut-down chat's instance rejects calls
summary: Stop calling an instance once its chat shuts down, and catch the rejection where a late call can happen.
issues: [2786]
items:
  - key: ChatInstance
    kind: symbol
    change: behavior
    detection: runtime
---

### Who is affected

Hosts that keep a `ChatInstance` after its chat leaves the page, such as one saved on `window`, in a store, or in a backend callback that's still running. In 1.x most calls on such an instance did nothing and gave no sign.

A chat shuts down when the grace window runs out with no new mount, or when it's removed with `lifecycle.onUnmount` set to `'destroy'`. A destroyed chat shuts down as the destroy starts, so a handler for its end-of-chat events, such as `human_agent:endChat`, already gets the new behavior. While the chat is still running, in the window or picked up by a new mount, the instance you hold keeps working.

Once the chat shuts down, a call on its instance does this:

- A member that returns a promise rejects with an `Error` that names the member. That covers `changeView`, `restartConversation`, `send`, the `messaging` and `serviceDesk` members that return a promise, `input.updateContent`, `input.getEditor`, and a custom panel's `open` and `close`.
- Any other member does nothing, as before, and logs a console error the first time you call it on that instance. `on` and `once` add no handler. `state.subscribe` and `state.select` add no listener and return a function that does nothing. `requestFocus` returns `false`.
- These keep working, with no error: `off`, `state.get()`, `getState()`, an unsubscribe function from an earlier `subscribe` or `select`, and the `writeableElements` property.

A call that started before the shutdown finishes as it would have.

### What to do

- Take the instance from each mount's `onBeforeRender`, and stop using an old one once its chat is gone.
- In `customSendMessage`, stop work when its `signal` aborts with `CancellationReason.CHAT_REMOVED`. The chat is gone, so a later call on the instance rejects.
- Add a `.catch` to a late call that you don't `await`, such as `addMessage` or `addMessageChunk` from a backend callback. Otherwise the rejection shows as an unhandled rejection, which can fail your own test suite.

See [Keeping a chat through a remount](../../../Lifecycle.md#when-the-chat-shuts-down) for when a chat shuts down.

### Before (1.x)

```ts
// Resolved and did nothing once the chat was gone.
await instance.messaging.addMessage(reply);
```

### After (2.0)

```ts
instance.messaging.addMessage(reply).catch(() => {
  // The chat shut down; there's nobody left to show the reply to.
});
```
