---
title: 'Feedback: pre:feedback and a read-only feedback'
summary: Change the saved feedback text and categories, or stop a feedback interaction, in pre:feedback, and treat feedback as a read-only notice.
issues: [2847, 2969]
items:
  - key: BusEventType.FEEDBACK
    kind: event
    change: behavior
    detection: silent
    aliases: ['feedback']
  - key: BusEventFeedback
    kind: symbol
    change: behavior
    detection: silent
---

### Who is affected

Hosts with a `feedback` handler that changes `isPositive`, `text`, or `categories`, and counts on the chat saving the change in the message's `history.feedback`.

Most hosts get no warning. In strict-mode code, such as a module, a handler that changes the frozen event throws a `TypeError`, which the chat logs. Other code changes nothing, with no error.

### What changed

**`pre:feedback` is the new place to change or stop feedback.** It fires before an interaction takes effect: when the user submits feedback, and when a feedback button opens the details popup. The chat waits for each handler before the controls change, so keep handlers fast.

- You can change `text` and `categories`. The chat saves what the event holds after the last handler.
- `isPositive`, `interactionType`, `message`, and `messageItem` are read-only. Assigning one throws a `TypeError` in strict-mode code and changes nothing.
- Set `cancel` to `true` to stop the interaction. The chat saves nothing, the buttons and the details popup stay as they were, and `feedback` doesn't fire. A handler that throws does the same, and the chat logs the error.
- Closing the details popup doesn't fire `pre:feedback`, so a handler can't keep the popup open. A close while handlers run ends that interaction, and the chat saves nothing from it.
- While handlers run, the chat ignores further feedback clicks on that message.

**`feedback` is a read-only notice.** It fires after the interaction takes effect. Its values are frozen copies, and its `text` and `categories` are what the chat saved. In 1.x, when the user submitted the details popup, the chat saved the `isPositive`, `text`, and `categories` a handler had set by the time it returned. In 2.0, changing them changes nothing. The message and item are copies, so they no longer match the stored objects by identity.

### What to do

- Move edits to `text` or `categories` from `feedback` to `pre:feedback`.
- Stop changing `isPositive`. The user's choice is what the chat saves.
- To stop an interaction, set `cancel` in `pre:feedback`.
- Keep reading `feedback` to send ratings to your own service.

### Before (1.x)

```ts
import {
  BusEventType,
  FeedbackInteractionType,
  type BusEventFeedback,
  type ChatInstance,
} from '@carbon/ai-chat';

function trimFeedback(instance: ChatInstance) {
  instance.on({
    type: BusEventType.FEEDBACK,
    handler: (event: BusEventFeedback) => {
      if (event.interactionType === FeedbackInteractionType.SUBMITTED) {
        // The chat saved this edited text.
        event.text = event.text?.trim();
      }
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  FeedbackInteractionType,
  type BusEventPreFeedback,
  type ChatInstance,
} from '@carbon/ai-chat';

function trimFeedback(instance: ChatInstance) {
  instance.on({
    type: BusEventType.PRE_FEEDBACK,
    handler: (event: BusEventPreFeedback) => {
      if (event.interactionType === FeedbackInteractionType.SUBMITTED) {
        // The chat saves the text this event holds after the last handler.
        event.text = event.text?.trim();
      }
    },
  });
}
```
