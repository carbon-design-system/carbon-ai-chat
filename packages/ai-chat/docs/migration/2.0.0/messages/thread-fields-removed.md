---
title: The thread fields are gone from messages
summary: Stop setting thread_id and parent_thread_id, or keep them as your own fields and narrow them when you read them.
issues: [2842]
items:
  - key: MessageRequest.thread_id
    kind: symbol
    change: removed
    detection: silent
  - key: MessageRequest.parent_thread_id
    kind: symbol
    change: removed
    detection: silent
  - key: MessageResponse.thread_id
    kind: symbol
    change: removed
    detection: silent
---

### Who is affected

Hosts that set or read `thread_id` or `parent_thread_id` on a request or a response. The chat never used these values. In 1.x it set `thread_id` to `"main"` on any message that had none, its own messages included. 2.0.0 drops both fields from the types, and the chat sets neither one.

A value you set still reaches every place your other fields do: events, `customSendMessage`, chat state, and history. It's now a field of your own, typed `unknown`. A literal that sets it still compiles.

- A TypeScript host that reads `thread_id` as a string gets a type error.
- A host that expects `"main"` gets `undefined`, with no error.
- In 1.x, once a response carried `context`, the chat replaced the `thread_id` on your next request with `"main"`. In 2.0.0 your value reaches `customSendMessage` as you set it.

### What to do

If you don't use the values, stop setting them, and stop reading `"main"` from the chat's messages. If you do use them, keep setting them, and narrow them when you read them, as below.

### Before (1.x)

```ts
import type { MessageRequest } from '@carbon/ai-chat';

function threadOf(request: MessageRequest): string {
  return request.thread_id ?? 'main';
}
```

### After (2.0)

```ts
import type { MessageRequest } from '@carbon/ai-chat';

function threadOf(request: MessageRequest): string {
  return typeof request.thread_id === 'string' ? request.thread_id : 'main';
}
```
