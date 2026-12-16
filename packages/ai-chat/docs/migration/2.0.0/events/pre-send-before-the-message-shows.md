---
title: pre:send runs before the message shows, and can cancel
summary: Set cancel in pre:send to stop a send, keep the message ID as it is, and move work that needs the queue's turn into customSendMessage.
issues: [2847, 2969]
items:
  - key: BusEventType.PRE_SEND
    kind: event
    change: behavior
    detection: silent
    aliases: ['pre:send']
  - key: BusEventType.SEND
    kind: event
    change: behavior
    detection: silent
    aliases: ['send']
  - key: BusEventType.CUSTOM_REQUEST_FOOTER_SLOT
    kind: event
    change: behavior
    detection: silent
    aliases: ['customRequestFooterSlot']
---

### Who is affected

Hosts with a `pre:send` or `send` handler, and hosts that draw request footers. In particular, hosts whose handlers:

- Read the conversation in `pre:send` and expect the new message, or the reply to the last one, to be there.
- Change the message's `id` in `pre:send`.
- Edit the message in `pre:send` and expect the user's bubble or the request footer to keep the message as the user sent it.
- Throw in `pre:send` or `send` to fail a send, or count on the chat to wait for a `send` handler.
- Expect `customRequestFooterSlot` to fire before `pre:send`.

Most hosts get no warning: the code still compiles and runs. A handler that changes the message `id` gets a `TypeError` when the send rejects.

### What changed

**`pre:send` fires first.** In 1.x it fired when the message left the send queue, after the message already showed. In 2.0, it fires as soon as the send starts, before the chat does anything else. Handlers for sends that overlap still run in the order the sends were made.

**`pre:send` can stop a send.** Set `cancel` to `true`, now or after an `await`. The chat then does none of the send's work:

- Nothing shows, and nothing is announced.
- The home screen and the response panel stay as they were.
- Pending structured data stays in the input. A canceled send clears the typed text; attachments stay.
- A chat that hasn't loaded doesn't start loading. The next time the chat opens, it loads and asks for the welcome message as usual.
- `send` doesn't fire, and `customSendMessage` isn't called.
- The send resolves with no error.

**A `pre:send` failure stops the send too.** A handler that throws or rejects stops it the same way. The chat logs the error once, and the send rejects with the value you threw. In 1.x, the chat showed the message, marked it failed, and reported it through `onError`. In 2.0 nothing shows and `onError` isn't called. The welcome request is the exception: its failure fails the load, so `onError` gets a `HYDRATION` error and the status becomes `'error'`.

**The message ID is fixed.** A `pre:send` handler can still change the request, such as `input.text`, but not its `id`. Changing the `id` fails the send with a `TypeError`.

**The bubble shows your edits.** In 1.x the bubble showed the message before `pre:send` ran, so your edits went to `customSendMessage` but never showed. In 2.0 the edited message is the one the chat uses: the bubble, the stored message, `customRequestFooterSlot`, `send`, and `customSendMessage` all get it. The bubble shows only once your handlers finish. It draws the message as before: `input.display_content` if the message has any, otherwise `history.label`, such as a button's, otherwise `input.text`. A message typed in the input carries `display_content`, so changing only `input.text` changes what goes out but not what shows. Edit `display_content` to change what a typed message shows.

**Your message stays writable.** In 1.x, `messaging.send` froze the object you passed, but 2.0 leaves it as it was and sends its own copy.

**`send` is a notice.** It still fires when the message leaves the queue, just before `customSendMessage`. The chat doesn't wait for a Promise a `send` handler returns. A handler that throws is logged, and the message still goes out.

**`customRequestFooterSlot` fires after `pre:send`.** It carries the message with your `pre:send` edits, the same one the bubble shows.

### What to do

- To stop a send on purpose, set `cancel` in `pre:send`. Throw only for a real error.
- To change what a typed message shows, edit `input.display_content` in `pre:send`. Editing only `input.text` changes what goes out.
- To change what goes out without changing the bubble, make the change in your `customSendMessage` instead of `pre:send`. A message sent with `messaging.send` and no `display_content` shows your edited `input.text`.
- Don't change the message `id` in `pre:send`. Set the `id` on the request you pass to `messaging.send` instead.
- A `pre:send` handler now runs before earlier sends finish. If it reads the conversation, it sees the state at the time of the send.
- Move work the send must wait for out of `send` and into `pre:send`, or into your `customSendMessage`.
- A `pre:send` handler that waits on the user, such as a confirm dialog, holds later sends. A later send waits up to 10 seconds for the handlers before it, then fails.
- A send whose `pre:send` handlers are still running isn't a turn yet, so Stop has nothing to stop. The send goes out once the handlers accept.
- The welcome request goes through `pre:send` too, with empty text and the source `MessageSendSource.WELCOME_REQUEST`. Check the source before you cancel on empty text.

### Before (1.x)

```ts
import {
  BusEventType,
  type BusEventPreSend,
  type ChatInstance,
} from '@carbon/ai-chat';

function blockEmptySends(instance: ChatInstance) {
  instance.on({
    type: BusEventType.PRE_SEND,
    handler: (event: BusEventPreSend) => {
      if (!event.data.input.text?.trim()) {
        // 1.x: the message already showed. This marked it failed.
        throw new Error('Empty message');
      }
    },
  });
}
```

### After (2.0)

```ts
import {
  BusEventType,
  MessageSendSource,
  type BusEventPreSend,
  type ChatInstance,
} from '@carbon/ai-chat';

function blockEmptySends(instance: ChatInstance) {
  instance.on({
    type: BusEventType.PRE_SEND,
    handler: (event: BusEventPreSend) => {
      const isWelcome = event.source === MessageSendSource.WELCOME_REQUEST;
      if (!isWelcome && !event.data.input.text?.trim()) {
        // The message never shows, and the send resolves.
        event.cancel = true;
      }
    },
  });
}
```
