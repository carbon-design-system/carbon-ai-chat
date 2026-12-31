---
title: Event handler types take EventBus names
summary: Rename EventHandlers to EventBus and TypeAndHandler to EventBusSubscription, or run the type-rename codemod once to rename them for you.
issues: [2938]
items:
  - key: EventHandlers
    kind: symbol
    change: renamed
    detection: compile
    replacement: [EventBus]
  - key: TypeAndHandler
    kind: symbol
    change: renamed
    detection: compile
    replacement: [EventBusSubscription]
---

### Who is affected

TypeScript hosts that type the handler objects they pass to `on`, `off`, and `once`, or the object that has those methods. {@link EventBus} and {@link EventBusSubscription} take two optional type parameters: the instance a handler receives and the events it can register for. Without them, each means what its 1.x name meant. Nothing changes at run time.

### What to do

Run the type-rename codemod once, on your 1.x code, before any other 2.0.0 codemod:

```bash
npx @carbon/ai-chat-upgrade migrate type-renames src --write
```

Run it only once. To rename by hand, replace each 1.x name with its 2.0 name from the table.

### Before (1.x)

```ts
import { BusEventType, type TypeAndHandler } from '@carbon/ai-chat';

export const logReceive: TypeAndHandler = {
  type: BusEventType.RECEIVE,
  handler: (event) => console.log(event.type),
};
```

### After (2.0)

```ts
import { BusEventType, type EventBusSubscription } from '@carbon/ai-chat';

export const logReceive: EventBusSubscription = {
  type: BusEventType.RECEIVE,
  handler: (event) => console.log(event.type),
};
```
