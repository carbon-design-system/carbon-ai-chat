---
title: Server communication
children:
  - ./MessageFormat.md
  - ./UpsertMessage.md
  - ./AddMessageChunk.md
  - ./StructuredData.md
  - ./CustomHistory.md
  - ./StatePersistence.md
  - ./Lifecycle.md
---

## Overview

Connect the Carbon AI Chat to your own server. It supports streaming results, non-streaming results, or a mix of both. You can take on two responsibilities:

1. **Exchanging messages** — receive a {@link MessageRequest | message request} when a user sends a message, and deliver a {@link MessageResponse | message response} back. This page shows how to wire that up with {@link PublicConfigMessaging.customSendMessage | customSendMessage}.
2. **Persisting history** — restore past conversations when the chat reopens. See [Conversation history](./CustomHistory.md).

Where you go next depends on what you build:

- [Message format](./MessageFormat.md) — the shape of the requests you receive and responses you return (for server / API authors).
- [Adding messages](./UpsertMessage.md) — the recommended insert-or-update-by-ID flow.
- [Adding messages (legacy)](./AddMessageChunk.md) — the older chunk-based streaming flow.
- [Structured data](./StructuredData.md) — send typed fields and uploaded files alongside the user's text.
- [Conversation history](./CustomHistory.md) — load and restore past conversations.
- [Session state persistence](./StatePersistence.md) — own where the chat's session and UI state is stored.
- [Keeping a chat through a remount](./Lifecycle.md) — keep the conversation when the chat leaves the page and comes back, or end it for good.

## Connecting your server

You pass your custom messaging configuration as part of the {@link PublicConfig | config}. You must provide a {@link PublicConfigMessaging.customSendMessage | customSendMessage} function, which the chat calls whenever the user sends a message. It also runs when you call {@link ChatInstanceMessaging.send | messaging.send}.

For more information, see [the examples page](https://github.com/carbon-design-system/carbon-ai-chat/tree/main/examples/react/basic-float/src/customSendMessage.ts).

The chat passes this function three parameters:

1. {@link MessageRequest}: the message being sent.
2. {@link CustomSendMessageOptions}: options for that message, including an abort signal to cancel the request.
3. {@link ChatInstance}: the Carbon AI Chat `instance` object.

The function can return nothing, or it can return a promise. If you return a promise, the chat does this:

1. Set up a message queue, passing the next message to your function only after the current one completes.
2. Show a loading indicator if the message takes a while to return (or to return its first chunk if streaming).
3. Throw a visible error and pass an abort signal if the wait exceeds the `messaging.messageTimeoutSecs` timeout, which you set in your {@link PublicConfig} with {@link PublicConfigMessaging.messageTimeoutSecs | messageTimeoutSecs}. The default is 150 seconds. This timeout is deprecated, and 2.0.0 removes it. See [Time the request yourself](#time-the-request-yourself).

If you do not return a promise, the chat does not queue your messages, and it skips the loading indicator when no first chunk comes back.

## Delivering responses

When you have a response, or part of one, push it to the screen through {@link ChatInstanceMessaging | messaging}. You have two flows:

- **Recommended flow:** {@link ChatInstanceMessaging.upsertMessage | upsertMessage} inserts or updates a message by ID through an updater function. One method covers streaming, regenerate, post-stream fixes, and optimistic updates. Use it for new work, especially more complex UI. See [Adding messages](./UpsertMessage.md).
- **Legacy flow:** {@link ChatInstanceMessaging.addMessage | addMessage} for one-shot, non-streaming inserts, and {@link ChatInstanceMessaging.addMessageChunk | addMessageChunk} for chunked streaming. Both are fully supported and not deprecated, and there are no plans to remove them. See [Adding messages (legacy)](./AddMessageChunk.md).

Nothing stops you from mixing the two flows, but it isn't recommended or fully tested.

For the data shape in either flow, see [Message format](./MessageFormat.md).

## Ignore replies from before a restart

Set {@link MessageResponse.request_id | request_id} to the outgoing request's {@link MessageRequest.id | id} on every reply or update. Use the request passed to {@link PublicConfigMessaging.customSendMessage | customSendMessage}. The chat then drops replies to requests from before a restart or clear, even if their first response arrives late. You can keep using the same saved chat instance.

```typescript
import type { MessageResponse, PublicConfig } from '@carbon/ai-chat';

export const config: PublicConfig = {
  messaging: {
    customSendMessage: async (request, options, instance) => {
      const result = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: options.signal,
      });
      if (!result.ok) {
        throw new Error(`Chat request failed: ${result.status}`);
      }
      const response: MessageResponse = await result.json();
      await instance.messaging.addMessage({
        ...response,
        request_id: request.id, // Drops this reply if its conversation ended.
      });
    },
  },
};
```

For streaming, include the request ID on **every delivery**, starting with the first chunk:

- Partial and complete item chunks: set `streaming_metadata.request_id` beside `response_id`.
- Final response chunks: set `final_response.request_id`.
- Upserts: set `request_id` on each message the updater returns.

Omitted or unknown request IDs keep the prior behavior; they do not provide this protection. A welcome or background message with no request can still omit the field. Use the chat's generated request ID, and never reuse it across conversations. The chat remembers these IDs for the life of the instance; this tracking does not persist when you create a new instance.

## Time the request yourself

> **Deprecated:** {@link PublicConfigMessaging.messageTimeoutSecs | messageTimeoutSecs} and {@link CancellationReason.TIMEOUT} are deprecated, and 2.0.0 removes them. On 1.x they work as before: by default, the chat cancels a send that gets no reply in 150 seconds. In 2.0.0 the chat runs no timer on a request.

To switch now, set `messageTimeoutSecs` to `0` and time the request in `customSendMessage`. Combine the chat's abort signal with your own timeout, and pass both to `fetch`. A timeout rejects your promise, and the turn fails.

```typescript
import type { MessageResponse, PublicConfig } from '@carbon/ai-chat';

export const config: PublicConfig = {
  messaging: {
    messageTimeoutSecs: 0, // Turns off the chat's own timer on 1.x.
    customSendMessage: async (request, options, instance) => {
      const result = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        // Aborts on Stop, restart, or removal, or after 150 seconds.
        signal: AbortSignal.any([options.signal, AbortSignal.timeout(150_000)]),
      });
      if (!result.ok) {
        throw new Error(`Chat request failed: ${result.status}`);
      }
      const response: MessageResponse = await result.json();
      await instance.messaging.addMessage({
        ...response,
        request_id: request.id,
      });
    },
  },
};
```

The chat's timer ends at the first message, chunk, or upsert. Yours covers the whole request, because reading the body also stops when the signal aborts. `AbortSignal.any` needs Safari 17.4 or Firefox 124 or later. For older browsers, abort your own `AbortController` from a timer and from the chat's signal.

## Cancelling request (stop streaming)

While content streams, users can stop the stream in two ways:

1. Clicking the "stop streaming" button in the input field
2. Restarting or clearing the conversation

Both actions cancel the request. Cancellation works the same across flows: the same abort signal works whether you deliver responses with {@link ChatInstanceMessaging.addMessageChunk | addMessageChunk} or {@link ChatInstanceMessaging.upsertMessage | upsertMessage}. Only the way you deliver the final state differs.

### 1. Mark your stream as cancellable

Set `cancellable: true` in the {@link ItemStreamingMetadata | streaming metadata} of the items you stream to show the "stop streaming" button.

With {@link ChatInstanceMessaging.addMessageChunk | addMessageChunk}, set it on the partial item chunk as a {@link StreamChunk | stream chunk}:

```typescript
const chunk: StreamChunk = {
  partial_item: {
    response_type: MessageResponseTypes.TEXT,
    text: streamedText,
    streaming_metadata: {
      id: '1',
      cancellable: true, // Shows the "stop streaming" button
    },
  },
  streaming_metadata: {
    response_id: responseID,
  },
};
```

With {@link ChatInstanceMessaging.upsertMessage | upsertMessage}, set it on the item in the message your updater returns while the message is in the {@link MessageState.STREAMING | streaming} state.

#### Disable stop during one step

Send `cancellable: false` before a step that must finish, such as saving a batch of records. The button stays visible but disabled. Send `true` after that step to enable it again. This also works when {@link PublicConfigMessaging.showStopButtonImmediately | showStopButtonImmediately} showed the button before the first update. If the button is hidden, `false` leaves it hidden.

- With upserts, any explicit `false` in the snapshot wins over `true` on another item.
- With chunks, the latest explicit value on a partial item applies to that response.
- If an update omits the flag, that response's setting stays as it was in either flow.
- If several responses stream at once, any response marked `false` keeps the shared button disabled until it permits stop or ends.
- Once the user clicks stop, a later `true` cannot enable the button again while that stop is pending.

For a response already streaming through upserts, wrap the step like this. Pass the request's abort signal and keep each item's streaming ID.

```typescript
import { ChatInstance, MessageState } from '@carbon/ai-chat';

async function protectStep(
  instance: ChatInstance,
  responseID: string,
  signal: AbortSignal,
  saveRecords: () => Promise<void>
) {
  const setCancellable = (cancellable: boolean) =>
    instance.messaging.upsertMessage(
      responseID,
      MessageState.STREAMING,
      (previous) => {
        if (!previous?.output.generic?.length) {
          throw new Error('Start the response before protecting a step.');
        }
        return {
          ...previous,
          output: {
            ...previous.output,
            generic: previous.output.generic.map((item) => {
              const metadata = item.streaming_metadata;
              if (!metadata?.id) {
                throw new Error('Give each streamed item an ID first.');
              }
              return {
                ...item,
                streaming_metadata: { ...metadata, cancellable },
              };
            }),
          },
        };
      }
    );

  signal.throwIfAborted();
  await setCancellable(false);
  try {
    signal.throwIfAborted();
    await saveRecords();
  } finally {
    if (!signal.aborted) {
      await setCancellable(true);
    }
  }
}
```

For chunks, send a partial item with `cancellable: false`, then send one with `true` after the step. Keep the same item ID. Finalize the response as shown in step 3, including when the step fails. Disabling stop does not prevent a timeout or conversation restart.

### 2. Listen for cancellation

The {@link CustomSendMessageOptions.signal | abort signal} fires when a message request is cancelled. On abort, the signal's `reason` holds one value from the {@link CancellationReason} enum:

- {@link CancellationReason.STOP_STREAMING} (`"Stop streaming"`) - the user clicked the stop streaming button
- {@link CancellationReason.CONVERSATION_RESTARTED} (`"Conversation restarted"`) - the user restarted or cleared the conversation
- {@link CancellationReason.TIMEOUT} (`"Request timeout"`) - the request exceeded the configured timeout. Deprecated, and 2.0.0 removes it with the timeout. See [Time the request yourself](#time-the-request-yourself).
- {@link CancellationReason.CHAT_REMOVED} (`"Chat removed"`) - the chat shut down: its grace window ran out after it was removed from the page, or `lifecycle.onUnmount: 'destroy'` ended it. A removal alone doesn't abort the request, because a mount inside the window picks it up. After the window runs out, the saved session stays, so the next chat on the page can resume the conversation; don't end the conversation on your server then. After a destroy, the conversation is over, and your app knows it set `onUnmount: 'destroy'`.
- {@link CancellationReason.TURN_FAILED} (`"Turn failed"`) - you marked the turn failed with {@link ChatInstanceMessaging.failTurn} while it was still running

Check whether the request was cancelled with `signal.aborted`, or by listening for the "abort" event, and read the reason from `signal.reason`. The abort signal handles every cancellation the same way.

```typescript
import { CancellationReason } from '@carbon/ai-chat';

async function customSendMessage(
  request: MessageRequest,
  requestOptions: CustomSendMessageOptions,
  instance: ChatInstance
) {
  let isCanceled = false;

  // Listen to abort signal (handles stop button, restart/clear, timeout, removal, and failTurn)
  const abortHandler = () => {
    isCanceled = true;
    const reason = requestOptions.signal?.reason;

    // Use enum for type-safe comparisons
    if (reason === CancellationReason.STOP_STREAMING) {
      console.log('User clicked stop streaming');
    } else if (reason === CancellationReason.CONVERSATION_RESTARTED) {
      console.log('Conversation was restarted/cleared');
    } else if (reason === CancellationReason.TIMEOUT) {
      console.log('Request timed out');
    } else if (reason === CancellationReason.CHAT_REMOVED) {
      console.log('Chat was removed; keep the conversation on the server');
    } else if (reason === CancellationReason.TURN_FAILED) {
      console.log('The turn was marked failed with messaging.failTurn');
    }

    // Stop your stream. Only finalize it if the conversation still exists.
  };
  requestOptions.signal?.addEventListener('abort', abortHandler);

  try {
    // Your streaming logic here, checking isCanceled periodically
    while (!isCanceled && hasMoreData) {
      // Stream chunks or upsert updates...
    }
  } finally {
    requestOptions.signal?.removeEventListener('abort', abortHandler);
  }
}
```

### 3. Deliver the final state

When the user clicks "stop streaming," exit your loop and deliver the final state to clear the streaming UI. Use the patterns below inside your send callback, where `request` is the outgoing request.

After a restart or clear, stop the loop and skip the final state. The conversation has already ended. If you still deliver it with the old request ID, the chat ignores it. Without that ID, your code must prevent late delivery after restart.

#### With addMessageChunk

Send a {@link FinalResponseChunk | final response chunk}. Optionally send a {@link CompleteItemChunk | complete item chunk} with `stream_stopped: true` first, and keep the flag on that item in the final response. The chat shows "Response stopped" below the item:

```typescript
// Optional: mark the item as stopped.
await instance.messaging.addMessageChunk({
  complete_item: {
    response_type: MessageResponseTypes.TEXT,
    text: partialText, // The text generated before cancellation
    streaming_metadata: {
      id: '1',
      stream_stopped: true,
    },
  },
  streaming_metadata: {
    response_id: responseID,
    request_id: request.id,
  },
});

// Finalize after the stop button; skip this after restart or clear.
await instance.messaging.addMessageChunk({
  final_response: {
    id: responseID,
    request_id: request.id,
    output: {
      generic: [
        {
          response_type: MessageResponseTypes.TEXT,
          text: partialText,
          // Keep the flag; the final item replaces the stopped one.
          streaming_metadata: { id: '1', stream_stopped: true },
        },
      ],
    },
  },
});
```

#### With upsertMessage

Call {@link ChatInstanceMessaging.upsertMessage | upsertMessage} with {@link MessageState.COMPLETE | the complete state}, which moves the message out of streaming and hides the "stop streaming" button. To show "Response stopped" below the response, set `streaming_metadata.stream_stopped: true` on its last item. The chat shows the line below every item that carries the flag. The flag needs the item's streaming `id`, so an item without streaming metadata can't carry it:

```typescript
await instance.messaging.upsertMessage(
  messageID,
  MessageState.COMPLETE,
  (prev) => ({
    ...prev!,
    request_id: request.id,
    output: {
      generic:
        prev?.output.generic?.map((item, index, items) =>
          index === items.length - 1 && item.streaming_metadata
            ? {
                ...item,
                streaming_metadata: {
                  ...item.streaming_metadata,
                  stream_stopped: isCanceled || undefined,
                },
              }
            : item
        ) ?? [],
    },
  })
);
```

### Important notes

- The "stop streaming" button appears with `cancellable: true`. An explicit `false` disables it; see the rules above for mixed items.
- Clicking the button fires the abort signal (with reason {@link CancellationReason.STOP_STREAMING}), but it does not stop your streaming on its own.
- Listen for the abort signal and stop your streaming logic. After the stop button, deliver the final state. After restart or clear, skip it.
- The abort signal also fires on conversation restarts and clears ({@link CancellationReason.CONVERSATION_RESTARTED}), on timeouts ({@link CancellationReason.TIMEOUT}), when the chat shuts down after it's removed from the page ({@link CancellationReason.CHAT_REMOVED}), and when you call {@link ChatInstanceMessaging.failTurn} on a running turn ({@link CancellationReason.TURN_FAILED}).
- With {@link ChatInstanceMessaging.addMessageChunk | addMessageChunk}, the button stays visible but disabled until a {@link FinalResponseChunk | final response chunk} arrives. With {@link ChatInstanceMessaging.upsertMessage | upsertMessage}, it hides when the message reaches {@link MessageState.COMPLETE | complete} (or {@link MessageState.ERROR | error}).
- If a {@link CancellationReason.TIMEOUT | timeout} cancels the message, the UI marks it as errored. The timeout is deprecated; see [Time the request yourself](#time-the-request-yourself).

### Show the button for work outside a request

Some work outlives `customSendMessage`, such as a backend agent run that keeps going after the call resolves, or one that is still running when the page reloads. To show the button for that work, set {@link InputConfig.showStopStreamingButton | input.showStopStreamingButton}. A click fires {@link BusEventType.STOP_STREAMING}; stop your work there and set the flag back to `false`.

```tsx
import { BusEventType, ChatContainer } from '@carbon/ai-chat';
import { useMemo } from 'react';

const input = useMemo(
  () => ({ showStopStreamingButton: isAgentRunning }),
  [isAgentRunning]
);

<ChatContainer
  messaging={{ customSendMessage }}
  input={input}
  onBeforeRender={(instance) => {
    instance.on({
      type: BusEventType.STOP_STREAMING,
      handler: async () => {
        await stopAgentRun();
        setIsAgentRunning(false);
      },
    });
  }}
/>;
```

- The flag adds to the chat's own logic. When a request or stream ends, the chat hides only the button it showed, so the button stays while the flag is `true`.
- The button is disabled until your handlers return, so await your stop call in the handler.
- Restarting or clearing the conversation does not change the flag.
- The flag has no effect while the chat is connected to a human agent.

## Welcome messages

By default, if the homescreen is disabled, the chat sends a {@link MessageRequest | message request} the first time a user opens it, with `input.text` set to a blank string and `history.is_welcome_request` set to true. This lets you inject a hard-coded greeting. To skip it, set {@link PublicConfigMessaging.skipWelcome | skipWelcome} to `true`.

To send your own welcome message, set {@link PublicConfigMessaging.skipWelcome | skipWelcome} to `true` and deliver the greeting yourself. For example, you might vary the text by user and respond in kind. Call {@link ChatInstanceMessaging.upsertMessage | upsertMessage} with `MessageState.COMPLETE`, which also lets you update the greeting later. If you use the legacy flow, call {@link ChatInstanceMessaging.addMessage | addMessage} instead.

## Message loading indicators

By default, the chat shows a loading indicator if no chunk or message arrives before your {@link PublicConfigMessaging.messageLoadingIndicatorTimeoutSecs | loading-indicator timeout} expires. The default is 4 seconds. To turn off this auto-show, set {@link PublicConfigMessaging.messageLoadingIndicatorTimeoutSecs | that timeout} to 0.

> **Deprecated:** {@link PublicConfigMessaging.messageLoadingIndicatorTimeoutSecs | messageLoadingIndicatorTimeoutSecs} is deprecated, and 2.0.0 removes it. On 1.x it works as before. In 2.0.0 the chat no longer shows the loading indicator on its own.

To drive the indicator yourself, set the timeout to 0. Then call {@link ChatInstance.updateIsMessageLoadingCounter | updateIsMessageLoadingCounter} with `"increase"` when your work starts and `"decrease"` when it ends. Do the same if your message streams slowly, has many thinking steps, or makes long-running API calls. If you show your own loading UI, read `instance.state.get().status` instead. It's `'submitted'` while the chat waits for a reply.

## Related

- [Message format](./MessageFormat.md) — the shape of the requests you receive and responses you return.
- [Adding messages](./UpsertMessage.md) — insert or update a message by ID.
- [Adding messages (legacy)](./AddMessageChunk.md) — the older chunk-based streaming flow.
- [Structured data](./StructuredData.md) — send typed fields and uploaded files alongside the user's text.
- [Conversation history](./CustomHistory.md) — load and restore past conversations.
