---
title: A remount keeps the conversation
summary: Delete lifecycle.reuseInstance, and set lifecycle.onUnmount to destroy wherever a remount must start a new chat.
issues: [2356]
items:
  - key: lifecycle.reuseInstance
    kind: config
    change: removed
    detection: silent
  - key: lifecycle.onUnmount
    kind: config
    change: behavior
    detection: silent
  - key: lifecycle.releaseGraceMs
    kind: config
    change: behavior
    detection: silent
  - key: BusEventType.CHAT_READY
    kind: event
    change: behavior
    detection: silent
    aliases: ['chat:ready']
---

### Who is affected

Every host. In 1.x, removing the chat shut it down, and the next mount started a new chat. In 2.0.0, a removed chat keeps running for a grace window, 3000 ms by default. A chat mounted on the same namespace inside that window picks up the running conversation: its messages, a live human agent chat, and an open confirmation.

So these no longer start a new chat:

- A route change that removes the chat and adds it back.
- A React `key` change.
- A conditional render that hides the chat and shows it again, such as on logout and login.

A TypeScript host that sets `lifecycle.reuseInstance` gets a type error. A host that sets it in a JSON `lifecycle` attribute gets no error; the chat ignores it.

A request in flight when the chat is removed keeps running, and its reply lands in the chat the next mount shows. The `customSendMessage` signal aborts with `CancellationReason.CHAT_REMOVED` only once the chat shuts down.

`lifecycle.onUnmount` and `lifecycle.releaseGraceMs` now apply to every chat. In 1.x they did nothing unless `reuseInstance` was on.

`chat:ready` fires once per load, not once per mount. A mount that picks up a running chat doesn't get it again. A restart loads again, so it fires again.

### What to do

1. Delete `lifecycle.reuseInstance`. With it set to `true`, nothing else changes for you.
2. Find each place where a remount must start a new chat, such as logout or a switch to another user. Set `lifecycle.onUnmount` to `'destroy'` there. Removing the chat then ends it for good: a live human agent chat ends, and saved session state is cleared, including accepted disclaimers. The next mount starts a new chat.
3. To start over while the chat stays on the page, call `messaging.restartConversation()`.
4. Move setup that each mount needs from a `chat:ready` handler to `onBeforeRender`, which runs for every mount. To add a welcome message once, check `instance.state.get().messages.length` rather than counting mounts.
5. If you add listeners in `onBeforeRender`, remove them when the mount goes away, with `off` or the function `state.subscribe` returns. A kept chat could otherwise run a listener twice.
6. In your own test suite, a chat one test unmounts can carry into the next test's mount. Set `onUnmount: 'destroy'` on the chat in tests, or give each test its own namespace.

See [Keeping a chat through a remount](../../../Lifecycle.md) for the grace window and the rules for each mount.

### Before (1.x)

```tsx
// Keep the conversation through a remount.
<ChatContainer namespace="support" lifecycle={{ reuseInstance: true }} />

// A new chat for each user.
<ChatContainer key={user.id} namespace="support" />
```

### After (2.0)

```tsx
// Keep the conversation through a remount. There's nothing to turn on.
<ChatContainer namespace="support" />

// A new chat for each user.
<ChatContainer
  key={user.id}
  namespace="support"
  lifecycle={{ onUnmount: 'destroy' }}
/>
```
