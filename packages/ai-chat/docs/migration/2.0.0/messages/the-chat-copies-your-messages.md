---
title: The chat copies the messages you pass in
summary: Set the message id yourself if you need it, and read stored messages from instance.state instead of your own objects.
issues: [2842]
items:
  - key: ChatInstanceMessaging.addMessage
    kind: symbol
    change: behavior
    detection: silent
  - key: ChatInstanceMessaging.insertHistory
    kind: symbol
    change: behavior
    detection: silent
  - key: ChatInstanceMessaging.addMessageChunk
    kind: symbol
    change: behavior
    detection: silent
  - key: messaging.customLoadHistory
    kind: config
    change: behavior
    detection: silent
  - key: ChatInstanceMessaging.upsertMessage
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that read a message object of their own after they pass it to the chat, or that count on the chat to freeze it.

In 1.x, `addMessage` and `insertHistory` wrote the chat's defaults onto your object. That gave it an `id` when it had none. Then the chat froze it. A `final_response` chunk, the items `customLoadHistory` returns, and the message an `upsertMessage` updater returns got the same writes.

In 2.0.0 the chat copies each message when you pass it in. It writes onto its copy and freezes only the copy. Your object stays as you made it. Nothing tells you about the change:

- If your code reads `message.id` from your object after `addMessage`, it gets `undefined` when you didn't set one.
- Your object doesn't get the chat's defaults, such as `history.timestamp`.
- A `pre:receive` handler's edits reach the stored message and `receive`, but not your object.
- Your object isn't frozen, so a later edit to it doesn't throw. The edit doesn't reach the chat, except through the shared values below.

`messaging.send` works the same way; see [Events](../../../Migration-2.0.0-events.md).

Some values can't be copied, such as functions, `Error` objects, and DOM nodes. The copy shares them with your object, and the chat doesn't freeze them. But if a handler puts one of your objects into the chat's copy, the chat can freeze it along with the copy.

### What to do

- If you need a message's ID, set `id` yourself before you pass the message in.
- Read stored messages from `instance.state`, or from the `receive` and `history:end` events, not from your own objects.
- If you counted on the freeze, freeze your object yourself with `Object.freeze`.

### Before (1.x)

```ts
import {
  MessageResponseTypes,
  type ChatInstance,
  type MessageResponse,
} from '@carbon/ai-chat';

async function reply(
  instance: ChatInstance,
  text: string
): Promise<string | undefined> {
  const message: MessageResponse = {
    output: { generic: [{ response_type: MessageResponseTypes.TEXT, text }] },
  };
  await instance.messaging.addMessage(message);
  // The chat wrote its generated ID onto the message.
  return message.id;
}
```

### After (2.0)

```ts
import { MessageResponseTypes, type ChatInstance } from '@carbon/ai-chat';

async function reply(instance: ChatInstance, text: string): Promise<string> {
  const id = crypto.randomUUID();
  await instance.messaging.addMessage({
    id,
    output: { generic: [{ response_type: MessageResponseTypes.TEXT, text }] },
  });
  return id;
}
```
