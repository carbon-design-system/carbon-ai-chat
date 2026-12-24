---
title: destroySession is removed
summary: Call restartConversation for a new conversation with the same user, and remount the chat with onUnmount set to destroy when a new user signs in.
issues: [2917]
items:
  - key: ChatInstance.destroySession
    kind: symbol
    change: removed
    detection: runtime
---

### Who is affected

Hosts that call `destroySession`, often when a user logs out. In 1.x it reset the saved session and closed the chat to the launcher. The old messages stayed, and reopening the chat loaded nothing. 2.0.0 removes it. A TypeScript build fails; other hosts get a `TypeError` when the call runs.

### What to do

Pick the replacement by what the call was for.

| You want | In 2.0 |
| --- | --- |
| A new conversation with the same user | `instance.messaging.restartConversation()` |
| A fresh chat for a new user, such as on logout | Remount the chat with `lifecycle: { reuseInstance: true, onUnmount: 'destroy' }` |

`restartConversation` clears the messages and ends a live human agent chat. If the window is open, the chat loads again: it shows the home screen if you turned it on, or sends the welcome request unless you set `skipWelcome`. It keeps the accepted disclaimer and whether the window is open.

When a chat with `onUnmount: 'destroy'` is removed, it ends for good. A live human agent chat ends, and the saved session is cleared, including the accepted disclaimer. The next mount loads as a new chat. If you own saved state through `persistedState`, your `onStateChange` gets the cleared value once. Save it, so the old session doesn't come back. See [Start fresh when the chat is removed](../../../Lifecycle.md#start-fresh-when-the-chat-is-removed).

Nothing replaces `keepOpenState`. To reset the saved session, remount the chat.

### Before (1.x)

```ts
async function logOut() {
  await instance.destroySession();
}
```

### After (2.0)

```tsx
import React from 'react';
import { ChatContainer } from '@carbon/ai-chat';

// A new user.id remounts the chat, and 'destroy' clears the last user's session.
function SupportChat({ user }: { user?: { id: string } }) {
  return user ? (
    <ChatContainer
      key={user.id}
      namespace="support"
      lifecycle={{ reuseInstance: true, onUnmount: 'destroy' }}
    />
  ) : null;
}
```

```ts
// The same user starts a new conversation.
await instance.messaging.restartConversation();
```
