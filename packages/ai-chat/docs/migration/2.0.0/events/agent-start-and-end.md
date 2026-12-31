---
title: Agent start and end
summary: Set cancel instead of cancelStartChat or cancelEndChat, expect a failed start to end the request, and don't count on a handler to keep an agent chat going when the agent, a restart, or destroy ends it.
issues: [2847, 2969]
items:
  - key: BusEventHumanAgentPreStartChat.cancelStartChat
    kind: symbol
    change: removed
    detection: silent
  - key: BusEventHumanAgentPreEndChat.cancelEndChat
    kind: symbol
    change: removed
    detection: silent
  - key: BusEventType.HUMAN_AGENT_PRE_START_CHAT
    kind: event
    change: behavior
    detection: silent
    aliases: ['human_agent:pre:startChat']
  - key: BusEventType.HUMAN_AGENT_PRE_END_CHAT
    kind: event
    change: behavior
    detection: silent
    aliases: ['human_agent:pre:endChat']
  - key: BusEventType.HUMAN_AGENT_END_CHAT
    kind: event
    change: behavior
    detection: silent
    aliases: ['human_agent:endChat']
  - key: BusEventType.HUMAN_AGENT_ARE_ANY_AGENTS_ONLINE
    kind: event
    change: behavior
    detection: silent
    aliases: ['human_agent:areAnyAgentsOnline']
---

### Who is affected

Hosts with a human agent service desk whose code:

- Sets `cancelStartChat` in `human_agent:pre:startChat`, or `cancelEndChat` in `human_agent:pre:endChat`.
- Cancels or throws in `human_agent:pre:endChat` to keep a chat going when the agent ends it, or when the conversation restarts.
- Waits in `human_agent:pre:receive` for the message that says the agent ended the chat, and counts on the chat to wait.
- Throws in `human_agent:pre:startChat`, and reads `requestCancelled` in `human_agent:endChat`.
- Changes `message` in `human_agent:pre:startChat`.
- Returns a Promise from `human_agent:endChat` or `human_agent:areAnyAgentsOnline`, and counts on the chat to wait for it.

A TypeScript host that sets `cancelStartChat` or `cancelEndChat` gets a type error. Other hosts get no warning: the flags do nothing now.

### What changed

**`cancel` is the only way to stop a start or an end.** `cancelStartChat` and `cancelEndChat` are gone. You can set `cancel` after an `await`.

**A stopped start always ends the request.** When a `human_agent:pre:startChat` handler sets `cancel`, the chat doesn't contact your service desk. It fires `human_agent:endChat` with `requestCancelled` set to `true`, and `startConversation()` resolves. A handler that throws or rejects stops the start the same way. The chat also shows its connecting error and logs the error once, and `startConversation()` rejects with the value you threw. In 1.x, a throw fired `human_agent:endChat` with `requestCancelled` set to `false`.

This is the one pre event whose post event still fires when it's canceled.

**`message` in `human_agent:pre:startChat` is read-only.** It's a frozen copy. Use `preStartChatPayload` to pass your own data to the desk.

**Only the user or your code can stop an end.** When the user confirms the end, or your code calls `endConversation()`, `human_agent:pre:endChat` works as a gate. Setting `cancel` keeps the chat going, and `endConversation()` resolves. A handler that throws keeps the chat going too, and `endConversation()` rejects with the value you threw.

When the agent ends the chat, when the conversation restarts, and when the chat is destroyed, the chat must end the agent chat. `human_agent:pre:endChat` still fires, so a handler can set `preEndChatPayload`. But the chat ignores `cancel`, and only logs a handler that throws. It waits at most 5 seconds for all the handlers together, then ends the chat without the payload. In 1.x, a handler could keep the chat going when the agent ended it, or when the conversation restarted.

When the agent ends the chat, those 5 seconds also cover the `human_agent:pre:receive` handlers for the message that says the agent ended the chat. The time your service desk's `endChat` takes comes out of what those handlers get, and the chat waits at most 5 seconds for `endChat` itself. If those handlers haven't settled when the time runs out, the message shows as the chat wrote it, without their edits, and the chat ends. In 1.x, a `human_agent:pre:receive` handler that never settled kept the chat from ending.

An end the user or your code asks for has no time limit of its own, so a handler can wait for the user to answer. But the agent, a restart, or destroy may need to end the chat while that end still runs. From then, its `human_agent:pre:endChat` handlers and the `human_agent:pre:receive` handlers for its message get at most 5 seconds in all. Then the agent chat ends without them, so a restart never waits forever.

**`human_agent:endChat` and `human_agent:areAnyAgentsOnline` are notices.** The chat doesn't wait for a Promise a handler returns. A handler that throws is logged, and the other handlers still run.

### What to do

- Replace `cancelStartChat` and `cancelEndChat` with `cancel`.
- Expect `human_agent:endChat` with `requestCancelled` set to `true` when a start stops, for a cancel or an error.
- Don't count on a handler to keep an agent chat going when the agent ends it, or on a restart. Set your payload quickly, within 5 seconds.
- Settle `human_agent:pre:receive` handlers quickly too. When the agent ends the chat, the message that says so shares those 5 seconds. So does the message for an end by the user or your code, once the agent, a restart, or destroy needs the chat to end.
- Pass your own data to the desk in `preStartChatPayload`, not in `message`.
- Move work the chat must wait for out of `human_agent:endChat`, into `human_agent:pre:endChat`.

### Before (1.x)

```ts
import {
  BusEventType,
  type BusEventHumanAgentPreEndChat,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own check. It resolves to true when the user may leave.
declare function mayLeave(): Promise<boolean>;

function confirmBeforeEnd(instance: ChatInstance) {
  instance.on({
    type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
    handler: async (event: BusEventHumanAgentPreEndChat) => {
      if (!(await mayLeave())) {
        event.cancelEndChat = true;
      }
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  type BusEventHumanAgentPreEndChat,
  type ChatInstance,
} from '@carbon/ai-chat';

// Your own check. It resolves to true when the user may leave.
declare function mayLeave(): Promise<boolean>;

function confirmBeforeEnd(instance: ChatInstance) {
  instance.on({
    type: BusEventType.HUMAN_AGENT_PRE_END_CHAT,
    handler: async (event: BusEventHumanAgentPreEndChat) => {
      // The chat ignores cancel when the agent ends the chat, on a restart,
      // and when the chat is destroyed.
      if (!(await mayLeave())) {
        event.cancel = true;
      }
    },
  });
}
```
