---
title: The active response ID is null between turns
summary: Read the newest response from messages if a control still needs it after its turn ends.
issues: [2745]
items:
  - key: ChatSDKState.activeResponseId
    kind: symbol
    change: behavior
    detection: silent
    aliases: [PublicChatState.activeResponseId]
---

### Who is affected

Hosts that read `activeResponseId` from chat state, most often to keep controls in the newest `user_defined` response enabled. In 2.0 the field is named `activeResponseID`, so a TypeScript host gets a type error at each read. The new meaning gives no signal, and renaming the read doesn't fix it.

In 1.x the field kept the last response after its turn ended. It also named a response you added outside any turn, and the last history message after a load. In 2.0 it names a response only while that response's turn is in flight. A turn starts when a send leaves the queue. It ends when your `customSendMessage` promise settles and none of its responses is still streaming. A response that streams in with no send counts as a turn while it streams. The field is `null` before the first reply, after the turn ends, after Stop or a failed turn, and after a history load.

### What to do

If a control should stay active on the newest response, read that response from `messages`, as the After block shows.

If a custom response only needs to know whether its own turn is still running, drop your subscription and ID check. The render state now carries `isActiveResponse`:

```tsx
import type { RenderUserDefinedState } from '@carbon/ai-chat';

function renderUserDefinedResponse(state: RenderUserDefinedState) {
  // Approve only while the reply that asked is still coming in.
  return (
    <button type="button" disabled={!state.isActiveResponse}>
      Approve
    </button>
  );
}
```

### Before (1.x)

```ts
instance.state.select(
  (state) => state.activeResponseId,
  // Your own code that marks the newest card.
  (id) => renderCards(id)
);
```

### After (2.0)

```ts
import type { Message } from '@carbon/ai-chat';

// The newest response, whether or not its turn has ended.
function newestResponseID(messages: readonly Message[]): string | null {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if ('output' in messages[index]) {
      return messages[index].id ?? null;
    }
  }
  return null;
}

instance.state.select(
  (state) => newestResponseID(state.messages),
  // Your own code that marks the newest card.
  (id) => renderCards(id)
);
```
