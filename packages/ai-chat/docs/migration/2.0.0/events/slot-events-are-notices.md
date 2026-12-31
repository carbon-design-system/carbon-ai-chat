---
title: Slot events are notices
summary: Render into slots from these events as before, but change stored messages with messaging.upsertMessage, and don't count on the chat waiting for your handler.
issues: [2847, 2969]
items:
  - key: BusEventType.USER_DEFINED_RESPONSE
    kind: event
    change: behavior
    detection: silent
    aliases: ['userDefinedResponse']
  - key: BusEventType.CHUNK_USER_DEFINED_RESPONSE
    kind: event
    change: behavior
    detection: silent
    aliases: ['chunk:userDefinedResponse']
  - key: BusEventType.CUSTOM_FOOTER_SLOT
    kind: event
    change: behavior
    detection: silent
    aliases: ['customFooterSlot']
  - key: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT
    kind: event
    change: behavior
    detection: silent
    aliases: ['customRequestFooterSlot']
  - key: BusEventType.MESSAGE_ITEM_CUSTOM
    kind: event
    change: behavior
    detection: silent
    aliases: ['messageItemCustom']
---

### Who is affected

Hosts with a `userDefinedResponse`, `chunk:userDefinedResponse`, `customFooterSlot`, `customRequestFooterSlot`, or `messageItemCustom` handler that:

- Changes the message or item in the event, and counts on the chat storing the change.
- Returns a Promise and counts on the chat to wait for it before it shows the next item or settles the call that added the message.
- Throws to make `addMessageChunk` or `upsertMessage` reject.
- Expects `customRequestFooterSlot` to fire before `pre:send`.

Most hosts get no warning. In strict-mode code, such as a module, a handler that changes the frozen data throws a `TypeError`, which the chat logs. Other code changes nothing, with no error.

### What changed

These five events tell you about a message or item the chat shows. Four of them let you render into a slot; `messageItemCustom` reports a click on a custom-event button. Your render functions and the DOM or React content you put in a slot still show, as before.

- **The data is read-only.** The message and item are frozen, so changing them changes nothing in the chat. In 1.x, the chat stored some of these edits. When the stored message isn't frozen, the event carries a frozen copy, so it doesn't match the stored object by identity. A chunk you pass to `addMessageChunk` is always copied first, so handlers can't change it either.
- **The chat doesn't wait.** Every handler runs right away, and the chat goes on without waiting for a Promise a handler returns. In 1.x, a slow handler held back the items after it, and the call that added the message.
- **Errors don't reach the call.** A handler that throws or rejects is logged, and the other handlers still run. In 1.x, a `chunk:userDefinedResponse` handler that threw made `addMessageChunk` reject.

`receive` still fires before the slot events of a message added with `addMessage` or a `final_response` chunk.

`customRequestFooterSlot` now fires after `pre:send`. It carries the message with your `pre:send` edits, the same one the bubble shows.

### What to do

- Render from these events as before.
- To change a stored message, call {@link ChatInstanceMessaging.upsertMessage}. To change one before it shows, use `pre:receive`. For restored messages, use `history:pre:load`.
- Keep other data in your own state, keyed by the message or slot.
- Catch your own errors in these handlers if you need them. The chat only logs them.

### Before (1.x)

```ts
import {
  BusEventType,
  type BusEventUserDefinedResponse,
  type ChatInstance,
} from '@carbon/ai-chat';

function markSeen(instance: ChatInstance) {
  instance.on({
    type: BusEventType.USER_DEFINED_RESPONSE,
    handler: (event: BusEventUserDefinedResponse) => {
      // The chat stored this edit.
      event.data.message.user_defined = {
        ...event.data.message.user_defined,
        seen: true,
      };
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  type BusEventUserDefinedResponse,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own state, keyed by the slot the chat names.
const seenSlots = new Set<string>();

function markSeen(instance: ChatInstance) {
  instance.on({
    type: BusEventType.USER_DEFINED_RESPONSE,
    handler: (event: BusEventUserDefinedResponse) => {
      if (event.data.slot) {
        seenSlots.add(event.data.slot);
      }
    },
  });
}
```
