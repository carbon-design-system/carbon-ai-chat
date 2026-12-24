---
title: The send callback must return a promise
summary: Mark your send callback async or return a promise from it; the rest of its body stays the same.
issues: [2006]
items:
  - key: messaging.customSendMessage
    kind: config
    change: reshaped
    detection: compile
---

### Who is affected

TypeScript hosts whose `customSendMessage` returns nothing. Its return type is now `Promise<void>`, so a callback that isn't `async` and returns no promise fails the type check.

JavaScript hosts get no error, and nothing changes for them when the page runs. A callback that returns nothing still runs, and the chat counts the send as done as soon as it returns, as in 1.x.

`customLoadHistory` already had to return a promise in 1.x. It doesn't change.

### What to do

Add `async` to the callback, or return a promise from it. Nothing else in the body has to change.

To make later messages wait for this one, return a promise that settles when your request finishes.

### Before (1.x)

```ts
import type { PublicConfig } from '@carbon/ai-chat';

// Your open connection to the assistant.
declare const socket: WebSocket;

// 1.x. In 2.0 this fails the type check: the callback returns nothing.
const config: PublicConfig = {
  messaging: {
    customSendMessage(request) {
      socket.send(JSON.stringify(request));
    },
  },
};
```

### After (2.0)

```ts
import type { PublicConfig } from '@carbon/ai-chat';

// Your open connection to the assistant.
declare const socket: WebSocket;

const config: PublicConfig = {
  messaging: {
    // Only `async` is new. The body is the same.
    async customSendMessage(request) {
      socket.send(JSON.stringify(request));
    },
  },
};
```
