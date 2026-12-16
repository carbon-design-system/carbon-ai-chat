---
title: 'History events: history:pre:load and history:load'
summary: Edit or stop restored messages in history:pre:load, and listen for history:load to learn they are in the conversation.
issues: [2847, 2969]
items:
  - key: BusEventType.HISTORY_BEGIN
    kind: event
    change: renamed
    detection: silent
    replacement: [BusEventType.HISTORY_PRE_LOAD]
    aliases: ['history:begin']
  - key: BusEventType.HISTORY_END
    kind: event
    change: renamed
    detection: silent
    replacement: [BusEventType.HISTORY_LOAD]
    aliases: ['history:end']
  - key: BusEventHistoryBegin
    kind: symbol
    change: renamed
    detection: compile
    replacement: [BusEventHistoryPreLoad]
  - key: BusEventHistoryEnd
    kind: symbol
    change: renamed
    detection: compile
    replacement: [BusEventHistoryLoad]
  - key: BusEventHistoryBegin.updateMessageIDs
    kind: symbol
    change: removed
    detection: compile
  - key: ChatInstanceMessaging.insertHistory
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts that load history, through `customLoadHistory` or `insertHistory`, and that:

- Listen for `history:begin` or `history:end`.
- Edit restored messages in `history:begin`, or read `updateMessageIDs`.
- Read the conversation in `history:end` and expect the restored messages to be missing.
- Change a message object after passing it to `insertHistory`, or count on the chat freezing it.

A TypeScript host that names `BusEventType.HISTORY_BEGIN`, `BusEventHistoryBegin`, or their `end` partners gets a build error. A host that listens for the string `history:begin` or `history:end` gets no error; its handler stops running.

### What changed

**`history:pre:load` replaces `history:begin`.** It fires before the restored messages enter the conversation. The chat waits for each handler, so a handler can `await` its own work first. Each message is a copy: edits show in the conversation, but never change the objects you passed in. The list itself is frozen, so you can't add or remove messages.

- Set `cancel` to `true` to add none of the messages. `insertHistory` resolves with nothing added. On the first load, the chat acts as if no history came back, and sends the welcome request.
- A handler that throws fails the load. `insertHistory` rejects with the value you threw. On the first load, the chat reports a hydration error to `onError`.
- Changing a message's `id` fails the load with a `TypeError`.

**`history:load` replaces `history:end`.** It fires after the messages are in the conversation, so `state.get()` lists them. In 1.x, `history:end` fired before they were added. Its messages are frozen, and the chat doesn't wait for its handlers. It doesn't fire after a cancel.

**`updateMessageIDs` is gone.** The chat never read it.

**`insertHistory` keeps copies.** The chat still writes its defaults onto each message you pass, such as a missing `id`. But it stores copies, and no longer freezes your objects.

### What to do

- Rename `history:begin` handlers to `history:pre:load`, and `BusEventHistoryBegin` to {@link BusEventHistoryPreLoad}.
- Rename `history:end` handlers to `history:load`, and `BusEventHistoryEnd` to {@link BusEventHistoryLoad}.
- Delete any code that sets `updateMessageIDs`.
- To keep a load out of the chat, set `cancel` instead of throwing. Throw only for a real error.
- To change a restored message after it shows, call {@link ChatInstanceMessaging.upsertMessage}.

### Before (1.x)

```ts
import {
  BusEventType,
  type BusEventHistoryBegin,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own function, such as one that hides account numbers.
declare function redact(text: string): string;

function redactHistory(instance: ChatInstance) {
  instance.on({
    type: BusEventType.HISTORY_BEGIN,
    handler: (event: BusEventHistoryBegin) => {
      event.messages.forEach((message) => {
        if ('input' in message && 'text' in message.input) {
          message.input.text = redact(message.input.text);
        }
      });
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  type BusEventHistoryPreLoad,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own function, such as one that hides account numbers.
declare function redact(text: string): string;

function redactHistory(instance: ChatInstance) {
  instance.on({
    type: BusEventType.HISTORY_PRE_LOAD,
    handler: (event: BusEventHistoryPreLoad) => {
      event.messages.forEach((message) => {
        if ('input' in message && 'text' in message.input) {
          message.input.text = redact(message.input.text);
        }
      });
    },
  });
}
```
