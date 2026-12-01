---
title: Three unused send sources are gone
summary: Delete code that checks for the history update, event, or other send source; the chat never sent with them.
issues: [1871]
items:
  - key: MessageSendSource.HISTORY_UPDATE
    kind: symbol
    change: removed
    detection: silent
    aliases: [historyUpdate]
  - key: MessageSendSource.EVENT
    kind: symbol
    change: removed
    detection: silent
  - key: MessageSendSource.OTHER
    kind: symbol
    change: removed
    detection: silent
---

### Who is affected

Code that compares a send's `source` with `MessageSendSource.HISTORY_UPDATE`, `MessageSendSource.EVENT`, or `MessageSendSource.OTHER`, in a `pre:send` or `send` handler or in your send callback. The chat never sent with these sources, so those branches never ran. A TypeScript host gets a build error. A comparison with the string value gets no signal.

### What to do

Delete those branches. A message your code sends through `messaging.send`, including an event message, has the source {@link MessageSendSource.INSTANCE_SEND}.

### Before (1.x)

```ts
// Inside a pre:send or send handler.
if (event.source === MessageSendSource.EVENT) {
  trackEventMessage(event.data);
}
```

### After (2.0)

```ts
import { MessageInputType } from '@carbon/ai-chat';

// Inside a pre:send or send handler. Event messages your code sends report
// INSTANCE_SEND, so check the message itself.
if (event.data.input.message_type === MessageInputType.EVENT) {
  trackEventMessage(event.data);
}
```
