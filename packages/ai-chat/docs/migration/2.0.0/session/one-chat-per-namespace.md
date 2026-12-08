---
title: Two chats can't share a namespace
summary: Give each chat on the page its own namespace, and keep user IDs out of it.
issues: [2356]
items:
  - key: namespace
    kind: config
    change: behavior
    detection: runtime
---

### Who is affected

Hosts that show two chats at once with the same namespace, or with none. In 1.x each chat ran on its own. In 2.0.0 the namespace names the conversation, so a chat can pick it up after a remount. Two live chats on one namespace are an error. The second one doesn't render. It reports the error through `onError` as `OnErrorType.INTEGRATION_ERROR`, and logs it to the console.

Two chats with no namespace collide too. So do two that are on screen at the same moment by accident, such as a chat that stays mounted through an exit animation while its replacement mounts.

### What to do

- Give each chat on the page its own namespace.
- Let an exit animation finish before the next chat on the same namespace mounts, or give the two their own namespaces.
- Don't put a user ID in the namespace. It's part of the chat's accessible label, and screen readers read it aloud. To start a new chat for a new user, set `lifecycle.onUnmount` to `'destroy'`.

### Before (1.x)

```tsx
// Two chats with no namespace each ran on their own.
<>
  <ChatContainer />
  <ChatCustomElement className="side-panel" />
</>
```

### After (2.0)

```tsx
<>
  <ChatContainer namespace="support" />
  <ChatCustomElement className="side-panel" namespace="sales" />
</>
```
