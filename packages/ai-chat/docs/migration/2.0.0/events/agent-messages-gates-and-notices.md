---
title: 'Agent messages: gates and notices'
summary: Edit or stop agent messages only in human_agent:pre:send and human_agent:pre:receive, and treat human_agent:send and human_agent:receive as read-only notices.
issues: [2847, 2969]
items:
  - key: BusEventType.HUMAN_AGENT_PRE_SEND
    kind: event
    change: behavior
    detection: silent
    aliases: ['human_agent:pre:send']
  - key: BusEventType.HUMAN_AGENT_SEND
    kind: event
    change: behavior
    detection: silent
    aliases: ['human_agent:send']
  - key: BusEventType.HUMAN_AGENT_PRE_RECEIVE
    kind: event
    change: behavior
    detection: silent
    aliases: ['human_agent:pre:receive']
  - key: BusEventType.HUMAN_AGENT_RECEIVE
    kind: event
    change: behavior
    detection: silent
    aliases: ['human_agent:receive']
  - key: ServiceDesk.sendMessageToAgent
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts with a human agent service desk whose code:

- Changes a message in `human_agent:send` or `human_agent:receive`, and counts on the change being stored.
- Changes the message in its service desk's `sendMessageToAgent`, and counts on the change being stored.
- Changes a message's `id` in `human_agent:pre:send` or `human_agent:pre:receive`.
- Throws in a `human_agent:send` handler to mark the message as failed.
- Returns a Promise from `human_agent:send` or `human_agent:receive`, and counts on the chat to wait for it.
- Changes an agent message in a `userDefinedResponse` handler.

Most hosts get no warning. In strict-mode code, such as a module, a handler that changes a frozen message throws a `TypeError`, which the chat logs. Other code changes nothing, with no error.

### What changed

**`human_agent:pre:send` and `human_agent:pre:receive` are the places to edit or stop a message.** The chat waits for each handler. Edits to `data` show, and so do edits to `responseUserProfile` in `human_agent:pre:receive`. The `files` in `human_agent:pre:send` are frozen.

A message typed in the input carries `input.display_content`, and the user's bubble draws that first. Changing only `input.text` in `human_agent:pre:send` changes what your service desk gets, but not what the bubble shows.

- Setting `cancel`, now or after an `await`, keeps the message out. Nothing shows, and the post event doesn't fire.
- A handler that throws or rejects keeps the message out too. The chat logs the error once. A message your desk passed to `sendMessageToUser` makes that call reject with the value you threw.
- Changing `data.id` keeps the message out. `sendMessageToUser` rejects with a `TypeError`. A user's message isn't sent, and the chat logs the `TypeError`.

**`human_agent:send` and `human_agent:receive` are read-only notices.** They fire after the chat sends or shows the message. The data is a frozen copy, so changing it changes nothing in the chat. The chat doesn't wait for a Promise a handler returns. A handler that throws is logged, and the other handlers still run.

In 1.x, edits made in these notices were stored. A `human_agent:send` handler that threw also marked the message as failed. In 2.0, the message stays sent.

**Edits your service desk makes in `sendMessageToAgent` aren't stored.** Your desk still gets the message, as before.

**Agent messages are stored as they arrive.** In 1.x, a `userDefinedResponse` handler that changed an agent message changed what the chat stored. In 2.0 it doesn't. Your handler still runs, and what it renders still shows.

### What to do

- Make your changes to a message in `human_agent:pre:send` or `human_agent:pre:receive`.
- To hide something the user typed, such as an account number, change both `input.text` and `input.display_content` in `human_agent:pre:send`.
- To keep a message out, set `cancel`. Throw only for a real error.
- Don't change `data.id`. If you need your own ID, keep it in your own state.
- Read `human_agent:send` and `human_agent:receive` data, but don't change it.
- Change an agent message in `human_agent:pre:receive`, before it shows. You can't change it afterward: `messaging.upsertMessage` rejects agent messages with a `TypeError`.
- Catch your own errors in `human_agent:send` and `human_agent:receive` handlers if you need them. The chat only logs them.

### Before (1.x)

```ts
import {
  BusEventType,
  type BusEventHumanAgentSend,
  type ChatInstance,
} from '@carbon/ai-chat';

function tagSentMessages(instance: ChatInstance) {
  instance.on({
    type: BusEventType.HUMAN_AGENT_SEND,
    handler: (event: BusEventHumanAgentSend) => {
      // 1.x: the chat stored this edit.
      event.data.input.structured_data = {
        ...event.data.input.structured_data,
        user_defined: { channel: 'web' },
      };
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  type BusEventHumanAgentPreSend,
  type ChatInstance,
} from '@carbon/ai-chat';

function tagSentMessages(instance: ChatInstance) {
  instance.on({
    type: BusEventType.HUMAN_AGENT_PRE_SEND,
    handler: (event: BusEventHumanAgentPreSend) => {
      // The chat stores this edit and sends it to your service desk.
      event.data.input.structured_data = {
        ...event.data.input.structured_data,
        user_defined: { channel: 'web' },
      };
    },
  });
}
```
