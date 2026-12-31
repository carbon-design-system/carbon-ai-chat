---
title: 'Receive and restart: gates, notices, and cleanup'
summary: Stop a message or a restart in its pre event, edit messages only in pre:receive, and move work the chat must wait for out of receive, restartConversation, chat:ready, and stopStreaming.
issues: [2847, 2969]
items:
  - key: BusEventType.PRE_RECEIVE
    kind: event
    change: behavior
    detection: silent
    aliases: ['pre:receive']
  - key: BusEventType.RECEIVE
    kind: event
    change: behavior
    detection: silent
    aliases: ['receive']
  - key: BusEventType.PRE_RESTART_CONVERSATION
    kind: event
    change: behavior
    detection: silent
    aliases: ['pre:restartConversation']
  - key: BusEventType.RESTART_CONVERSATION
    kind: event
    change: behavior
    detection: silent
    aliases: ['restartConversation']
  - key: BusEventType.CHAT_READY
    kind: event
    change: behavior
    detection: silent
    aliases: ['chat:ready']
  - key: BusEventType.STOP_STREAMING
    kind: event
    change: behavior
    detection: silent
    aliases: ['stopStreaming']
---

### Who is affected

Hosts with handlers for `pre:receive`, `receive`, `pre:restartConversation`, `restartConversation`, `chat:ready`, or `stopStreaming`. In particular, hosts whose handlers:

- Change a message's `id` or `request_id` in `pre:receive`.
- Change the message in `receive`, after an `upsertMessage` call completes it.
- Return a Promise from `receive`, `restartConversation`, `chat:ready`, or `stopStreaming`, and count on the chat to wait for it.
- Throw in one of those events to stop what the chat does next.

Most hosts get no warning: the code still compiles and runs. A `pre:receive` handler that changes `id` or `request_id` gets a `TypeError` when the call rejects.

### What changed

**`pre:receive` gates every completed message.** It fires before the chat stores a message from `addMessage`, from the final chunk of a stream, or from an `upsertMessage` call that completes a message. On each of these:

- Setting `cancel` keeps the message out, and the call resolves. A reply that was streaming leaves the conversation.
- A handler that throws or rejects keeps the message out too. The chat logs the error once, and the call rejects with the value you threw.
- Changing `id` or `request_id` fails the call with a `TypeError`. In 1.x, only `upsertMessage` checked the `id`, and `addMessage` stored the message under the new one.

**`receive` is a read-only notice.** The chat doesn't wait for a Promise a `receive` handler returns, so the next message's `pre:receive` can fire while it runs. The message is frozen. In 1.x, edits a `receive` handler made after `upsertMessage` completed a message were stored. In 2.0 they change nothing.

**`pre:restartConversation` is the last point to stop a restart.** Setting `cancel` keeps the conversation, and `restartConversation()` resolves. A handler that throws or rejects keeps it too, and `restartConversation()` rejects with the value you threw. Once every handler accepts, nothing can stop the restart.

**`restartConversation` is a notice.** It fires once the old conversation is cleared. The chat doesn't wait for its handlers before it loads the new conversation. A handler that throws can't stop the reload. In 1.x, a handler that awaited, then called `insertHistory`, ran before the reload. In 2.0, the reload starts first: its welcome request goes out, and the history you insert lands ahead of the welcome message.

**`chat:ready` and `stopStreaming` are notices.** In 1.x, a send that started loading the chat waited for every `chat:ready` handler, so one that never settled held the send forever. In 2.0, sends don't wait for `chat:ready`, so a send made from a `chat:ready` handler now goes out after the send that started loading, not before it. A Stop no longer waits for `stopStreaming` handlers, and a handler that throws doesn't keep the turn running. With `input.showStopStreamingButton`, the button is ready for another click right away, instead of staying disabled while your handler runs.

### What to do

- To keep a message out, set `cancel` in `pre:receive`. Throw only for a real error.
- Don't change `id` or `request_id` in `pre:receive`. Set them on the message you pass in.
- To change a message after it's stored, call `messaging.upsertMessage`. Don't edit `receive` data.
- Move work the chat must wait for before a reload, such as saving the old conversation, into `pre:restartConversation`.
- Catch your own errors in `receive`, `restartConversation`, `chat:ready`, and `stopStreaming` handlers if you need them. The chat only logs them.

### Before (1.x)

```ts
import { BusEventType, type ChatInstance } from '@carbon/ai-chat';

// Your own call. It resolves once your server saves the conversation.
declare function saveConversation(instance: ChatInstance): Promise<void>;

function saveBeforeEachRestart(instance: ChatInstance) {
  instance.on({
    type: BusEventType.RESTART_CONVERSATION,
    handler: async () => {
      // 1.x: the chat waited for this before it loaded again.
      await saveConversation(instance);
    },
  });
}
```

### After (2.0)

```ts
import { BusEventType, type ChatInstance } from '@carbon/ai-chat';

// Your own call. It resolves once your server saves the conversation.
declare function saveConversation(instance: ChatInstance): Promise<void>;

function saveBeforeEachRestart(instance: ChatInstance) {
  instance.on({
    type: BusEventType.PRE_RESTART_CONVERSATION,
    handler: async () => {
      // The chat waits for this, before it clears anything.
      await saveConversation(instance);
    },
  });
}
```
