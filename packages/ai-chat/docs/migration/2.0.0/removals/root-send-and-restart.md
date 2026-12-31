---
title: Send and restart through instance.messaging
summary: Replace instance.send and instance.restartConversation with the same calls on instance.messaging.
issues: [2742]
items:
  - key: ChatInstance.send
    kind: symbol
    change: removed
    detection: runtime
    replacement: [ChatInstanceMessaging.send]
  - key: ChatInstance.restartConversation
    kind: symbol
    change: removed
    detection: runtime
    replacement: [ChatInstanceMessaging.restartConversation]
---

### Who is affected

Hosts that call `instance.send()` or `instance.restartConversation()` on the chat instance. A TypeScript host gets a build error. In JavaScript, the call throws because the method no longer exists.

### What to do

Call {@link ChatInstanceMessaging.send} and {@link ChatInstanceMessaging.restartConversation} instead. They take the same arguments and fire the same events, and their promises settle the same way. Only the path changes.

### Before (1.x)

```ts
await instance.send('What is the weather today?');
await instance.send('Resync context', { silent: true });
await instance.restartConversation();
```

### After (2.0)

```ts
await instance.messaging.send('What is the weather today?');
await instance.messaging.send('Resync context', { silent: true });
await instance.messaging.restartConversation();
```
