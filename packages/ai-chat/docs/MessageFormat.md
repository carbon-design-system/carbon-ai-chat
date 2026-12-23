---
title: Message format
---

## Overview

Build the two payloads your server trades with Carbon AI Chat: the chat sends you a request, and your server returns a response. This page is for whoever writes the server, assistant, or API that builds those payloads. To wire the chat to that server in your host app, start with [Server communication](./CustomServer.md) and the delivery guides it links to.

When someone sends a message, the chat hands a {@link MessageRequest | request} to your {@link PublicConfigMessaging.customSendMessage | customSendMessage} function. Your code builds a {@link MessageResponse | response} and sends it back. Follow the links below to reach each type's full field reference.

## Requests

A {@link MessageRequest | request} is an outgoing user message. The fields you read most often:

- `input` ({@link MessageInput}) — the user input. `input.text` holds the typed or posted-back text. `input.structured_data` carries typed fields and uploaded files when present — see [Structured data](./StructuredData.md).
- `history` ({@link MessageRequestHistory}) — request metadata. `history.is_welcome_request` is `true` on the synthetic request the chat sends when a user first opens the chat (see [Welcome messages](./CustomServer.md#welcome-messages)).
- `context` — an opaque pass-through you can use to carry your own per-request data.

## Responses

A {@link MessageResponse | response} is what your server returns. Its core shape:

- `id` — a unique identifier for the response. When you stream, it must match the `response_id` on your chunks (see [Streaming](#streaming)). To update the message later, this is the key you pass to {@link ChatInstanceMessaging.upsertMessage | upsertMessage}.
- `output` ({@link MessageOutput}) — `output.generic` is an ordered array of response items, and each item is a {@link GenericItem | generic item}. Open that type to see its properties and every `response_type` it supports; those types ({@link MessageResponseTypes}) include text, image, button, card, user_defined, conversational search, and more.
- `message_options` ({@link MessageResponseOptions}) — message-level options such as `response_user_profile` and `reasoning`.
- `history` ({@link MessageResponseHistory}) — response metadata (timestamps, labels, error states, and feedback) that you persist and replay through [Conversation history](./CustomHistory.md).

A minimal response looks like this:

```typescript
const response: MessageResponse = {
  id: responseID,
  output: {
    generic: [
      {
        response_type: MessageResponseTypes.TEXT,
        text: 'Hello! How can I help?',
      },
    ],
  },
};
```

### Per-item options

`message_options` above is message-level. Each item in `output.generic` can also carry its own {@link GenericItemMessageOptions | `message_item_options`}, which is what turns on the two features attached to a single item rather than the whole message:

- `feedback` ({@link GenericItemMessageFeedbackOptions}) — show the thumbs up/down controls under this item. Set `is_on: true` and give it an `id` you can match the rating back to.
- `custom_footer_slot` ({@link GenericItemCustomFooterSlotOptions}) — render your own content under this item. Set `is_on: true` and give each item a `slot_name` that is unique across the conversation; anything you put in `additional_data` is handed to your render function. See [Custom message footer](./CustomMessageFooter.md).

```typescript
const item: GenericItem = {
  response_type: MessageResponseTypes.TEXT,
  text: 'Here is what I found.',
  message_item_options: {
    feedback: { is_on: true, id: 'feedback-1' },
    custom_footer_slot: {
      is_on: true,
      slot_name: `footer-${responseID}`,
      additional_data: { allow_copy: true },
    },
  },
};
```

Footers under a user's own message work the other way around: the chat creates the slot and your server sends nothing. See [Custom request footer](./CustomRequestFooter.md).

## Your own fields

A request or a response can carry fields of your own, such as a trace ID from your back-end. The chat keeps them on the message in events, in chat state, and in history, and never reads them. Give them names of your own, such as an `acme_` prefix, so they're unlikely to clash with a field the chat adds later.

Set a field of your own like any other:

```typescript
const response: MessageResponse = {
  id: responseID,
  output: {
    generic: [{ response_type: MessageResponseTypes.TEXT, text: 'Done.' }],
  },
  acme_trace_id: traceID,
};
```

When you read it back, its type is `unknown`. Narrow it before you use it:

```typescript
function traceIDOf(message: Readonly<Message>): string | undefined {
  const traceID = message.acme_trace_id;
  return typeof traceID === 'string' ? traceID : undefined;
}
```

To tell a request from a response, use {@link isMessageRequest} or {@link isMessageResponse}. A check such as `'input' in message` doesn't narrow a {@link Message}: both types declare `input` and `output`, one of them as reserved.

```typescript
function messageText(message: Readonly<Message>): string {
  if (isMessageRequest(message)) {
    return 'text' in message.input ? (message.input.text ?? '') : 'Chat event';
  }
  return `${message.output.generic?.length ?? 0} items`;
}
```

Keep these in mind:

- `input` and `output` are reserved. The chat treats a message with `input` as a request, so a response can't carry it, and a request can't carry `output`.
- A misspelled field name, such as `histroy`, compiles as a field of your own. Check the spelling of the fields the chat declares.
- To type your messages, extend {@link MessageRequest} or {@link MessageResponse}, or use a `type` alias. An interface that doesn't extend one of them doesn't type-check where the chat takes a message.

## Streaming

The shapes above describe a complete message. To build a response piece by piece, you have two ways to deliver it:

- [Adding messages](./UpsertMessage.md) — the recommended flow. You accumulate state in your app code and apply each update with one call, which sidesteps the chunk-shape contract.
- [Adding messages (legacy)](./AddMessageChunk.md) — the older chunk flow. It documents the full chunk reference: {@link StreamChunk}, {@link PartialItemChunk}, {@link CompleteItemChunk}, and {@link FinalResponseChunk}.

Both render the same {@link MessageResponse | response} shape shown above.

## Related

- [Server communication](./CustomServer.md) — wire the chat to your server.
- [Structured data](./StructuredData.md) — send typed fields and uploaded files on the request.
- [Adding messages](./UpsertMessage.md) — accumulate state and apply each update with one call.
- [Adding messages (legacy)](./AddMessageChunk.md) — deliver a response piece by piece.
- [Custom message footer](./CustomMessageFooter.md) — render your own content under an assistant item with `custom_footer_slot`.
- [Conversation history](./CustomHistory.md) — persist and replay responses.
