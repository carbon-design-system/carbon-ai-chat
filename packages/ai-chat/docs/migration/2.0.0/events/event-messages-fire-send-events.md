---
title: Event messages fire pre:send and send
summary: Expect event messages in your pre:send and send handlers, and check the message type before you treat a message as text.
issues: [1871]
items:
  - key: MessageInputType.EVENT
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that send event messages through `messaging.send`, with `input.message_type` set to `'event'`, and also listen for `pre:send` or `send`. In particular, hosts whose handlers:

- Read `input.text` and expect every message to have it.
- Change or cancel every message, such as a check that blocks empty text.
- Count `send` events as messages the user sent.

Most hosts get no warning. A handler that reads `input.text` without a check throws on an event message: the chat logs that, and the event send rejects.

### What changed

In 1.x, an event message skipped both events and went straight to `customSendMessage`. In 2.0 it goes through them like any other message:

- **`pre:send` runs first.** A handler can edit the event message, set `cancel` to stop it, or throw to fail it. A canceled event message resolves with no error; a failed one rejects with the value you threw.
- **`send` fires when it leaves the queue**, just before `customSendMessage`. Its message is frozen. It's the same event your `customSendMessage` gets as `busEventSend`.
- **The source is the sender**, such as {@link MessageSendSource.INSTANCE_SEND} for your own `messaging.send` call. Check {@link MessageInputType.EVENT} on the message to tell event messages apart.

Some things stay as they were. An event message shows nothing in the conversation and starts no loading indicator. It keeps the `thread_id` you set.

One thing changes on failure. In 1.x, a failed event message left an empty "You said" item in the conversation. In 2.0 it shows nothing, and screen readers hear nothing: the send rejects, and `onError` gets a `MESSAGE_COMMUNICATION` error.

### What to do

- In `pre:send` and `send` handlers, check `event.data.input.message_type` before you read `input.text` or change the message.
- Don't cancel on empty text without that check: an event message has no text, and neither does the welcome request.

### Before (1.x)

```ts
import {
  BusEventType,
  MessageSendSource,
  type BusEventPreSend,
  type ChatInstance,
} from '@carbon/ai-chat';

function blockEmptySends(instance: ChatInstance) {
  instance.on({
    type: BusEventType.PRE_SEND,
    handler: (event: BusEventPreSend) => {
      const { input } = event.data;
      const isWelcome = event.source === MessageSendSource.WELCOME_REQUEST;
      // 1.x: event messages never reached this handler.
      if (!isWelcome && !input.text?.trim()) {
        throw new Error('Empty message');
      }
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  MessageInputType,
  MessageSendSource,
  type BusEventPreSend,
  type ChatInstance,
} from '@carbon/ai-chat';

function blockEmptySends(instance: ChatInstance) {
  instance.on({
    type: BusEventType.PRE_SEND,
    handler: (event: BusEventPreSend) => {
      const { input } = event.data;
      const isEvent = input.message_type === MessageInputType.EVENT;
      const isWelcome = event.source === MessageSendSource.WELCOME_REQUEST;
      // Event messages and the welcome request have no text. Let them through.
      if (!isEvent && !isWelcome && !input.text?.trim()) {
        throw new Error('Empty message');
      }
    },
  });
}
```
