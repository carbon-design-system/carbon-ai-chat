---
title: 'Handlers: cancel, errors, and notices'
summary: Set cancel to stop an action on purpose, move work the chat must wait for into the matching pre event, and catch errors in notice handlers yourself.
issues: [2847]
items:
  - key: EventHandlers.on
    kind: symbol
    change: behavior
    detection: silent
  - key: EventHandlers.once
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts with event handlers that:

- Throw to stop an action, or count on a throw to skip the handlers after them.
- May throw by mistake in a pre event, where 1.x sometimes logged the error and went ahead, such as `historyPanel:pre:open`. In 2.0, that throw stops the action.
- Return a Promise from an event without `pre:` in its name, such as `receive` or `feedback`, and count on the chat to wait for it.
- Wait, inside a pre event handler, for a chat call that fires the same event, such as opening a second workspace from a `workspace:pre:open` handler. The inner event waits for your handler to finish, so neither can go on. After 10 seconds the inner call rejects.
- Change a pre event's payload while the chat is being destroyed or must end an agent chat.

Nothing warns you about these changes. Your code still compiles and runs.

### What changed

2.0.0 sorts every event into one of two kinds.

**Pre events** have `pre:` in their names, such as `pre:receive`. They fire before the chat acts. The chat calls the handlers one at a time and waits for each one. Each pre event ends in one of three ways:

- **Accepted.** No handler set `cancel`. The action goes ahead.
- **Canceled.** A handler set `cancel` to `true`, now or after an `await`. The action stops and fires none of its later events, unless that event's docs say so. A canceled `human_agent:pre:startChat`, for example, still fires `human_agent:endChat` with `requestCancelled` set. The call that started it resolves, with no error.
- **Failed.** A handler threw or its Promise rejected. The chat skips the later handlers and stops the action. It logs the error to the console once. The call that started it rejects with the value you threw, not a wrapped error.

**Notices** are every other event, such as `receive`, `feedback`, and `header:menuClick`. They tell you about something that already happened. The chat calls every handler right away, in the order you added them. It never waits for a Promise a handler returns. A handler that throws or rejects is logged, and the other handlers still run. A notice can't stop, change, or delay what the chat does.

One notice is an exception. After `disclaimerAccepted`, the chat waits for every handler to settle before it goes on, so you can record consent first. A handler that throws or rejects is logged, and the chat still goes on.

**Cleanup the chat must finish** can't be canceled. This includes ending an agent chat when the chat is destroyed. The chat still fires the pre event, so a handler can set its payload, such as `preEndChatPayload`. But the chat ignores `cancel`. It waits at most 5 seconds for all of that event's handlers together, then goes on. A payload set after that is not used.

In 1.x, the chat waited for each handler of almost every event, one at a time. A throw skipped the later handlers of that event, whatever its kind.

### What to do

- To stop an action on purpose, set `cancel` to `true` in its pre event. Throw only for a real error.
- Move work the chat must wait for, such as a check on your server, into the matching pre event.
- Don't wait in a pre event handler for a call that fires the same event. Start that call without waiting for it, and catch its errors.
- In a notice handler, catch your own errors if you need them. The chat only logs them.
- Keep handlers that may run during cleanup under 5 seconds.

The [Events](../../../Migration-2.0.0-events.md) topic lists the changes to each event.

### Before (1.x)

```ts
import {
  BusEventType,
  type BusEventReceive,
  type ChatInstance,
  type MessageResponse,
} from '@carbon/ai-chat';

// Your own call. It resolves to true once your server stores the message.
declare function saveToServer(message: MessageResponse): Promise<boolean>;

function saveEachMessage(instance: ChatInstance) {
  instance.on({
    type: BusEventType.RECEIVE,
    handler: async (event) => {
      // The chat waited for this, and a throw skipped later handlers.
      await saveToServer((event as BusEventReceive).data);
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  type BusEventPreReceive,
  type ChatInstance,
  type MessageResponse,
} from '@carbon/ai-chat';

// Your own call. It resolves to true once your server stores the message.
declare function saveToServer(message: MessageResponse): Promise<boolean>;

function keepUnsavedMessagesOut(instance: ChatInstance) {
  instance.on({
    type: BusEventType.PRE_RECEIVE,
    handler: async (event) => {
      const preReceive = event as BusEventPreReceive;
      // The chat waits for this before it shows the message.
      const saved = await saveToServer(preReceive.data);
      if (!saved) {
        // Keeps the message out of the chat, without an error.
        preReceive.cancel = true;
      }
    },
  });
}
```
