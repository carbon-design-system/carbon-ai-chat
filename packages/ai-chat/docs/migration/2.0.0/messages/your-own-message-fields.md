---
title: Requests and responses accept your own fields
summary: Narrow messages with isMessageRequest or isMessageResponse, and narrow your own fields before you use them.
issues: [2842]
items:
  - key: MessageRequest
    kind: symbol
    change: reshaped
    detection: compile
  - key: MessageResponse
    kind: symbol
    change: reshaped
    detection: compile
---

### Who is affected

TypeScript hosts only. The chat kept fields of your own in 1.x too; 2.0.0 adds them to the types. {@link MessageRequest} and {@link MessageResponse} now accept any field they don't declare, typed `unknown`, so you can set one without a cast. JavaScript hosts see no change.

Code that relied on the closed types breaks:

- `'input' in message` and `'output' in message` no longer tell a request from a response. Both types now declare both names, one of them as reserved, so the check can leave a response where you expect a request.
- An interface or a class of your own that doesn't extend these types no longer passes where the chat takes a message, such as {@link ChatInstanceMessaging.addMessage}.
- `Omit<MessageRequest, 'input'>` reads every field as `unknown`.
- `keyof MessageRequest` and `keyof MessageResponse` widen to `string | number`.
- A response literal with `input`, or a request literal with `output`, fails to compile. The chat treats a message with `input` as a request, so the names are reserved.
- A misspelled field in a literal, such as `histroy`, compiles as a field of your own. Nothing tells you.

### What to do

- Narrow a message with {@link isMessageRequest} or {@link isMessageResponse}. Each narrows in both branches, and each accepts a parsed JSON value.
- Narrow a field of your own before you use it, for example with `typeof`.
- Make your own message types extend {@link MessageRequest} or {@link MessageResponse}, or use a `type` alias. A class that implements one of them declares `[key: string]: unknown`.
- Use `Pick` in place of `Omit` to keep the declared field types.
- Check the spelling of the fields the chat declares.

### Before (1.x)

```ts
import type { Message, MessageResponse } from '@carbon/ai-chat';

interface TracedResponse {
  output: MessageResponse['output'];
  trace_id: string;
}

function textOf(message: Readonly<Message>): string {
  if ('input' in message) {
    return 'text' in message.input ? (message.input.text ?? '') : 'Chat event';
  }
  return `${message.output.generic?.length ?? 0} items`;
}
```

### After (2.0)

```ts
import {
  isMessageRequest,
  type Message,
  type MessageResponse,
} from '@carbon/ai-chat';

interface TracedResponse extends MessageResponse {
  trace_id: string;
}

function textOf(message: Readonly<Message>): string {
  if (isMessageRequest(message)) {
    return 'text' in message.input ? (message.input.text ?? '') : 'Chat event';
  }
  return `${message.output.generic?.length ?? 0} items`;
}

function traceIDOf(message: Readonly<Message>): string | undefined {
  return typeof message.trace_id === 'string' ? message.trace_id : undefined;
}
```
