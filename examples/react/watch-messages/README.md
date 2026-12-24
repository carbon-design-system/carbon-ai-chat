# Watch / Messages

Shows how to select public messages and conversation status into React while a button starts a partial response and the host completes it.

## What this example shows

- Docking the chat beside the host panel with the shipped sidebar classes, open on load with the minimize button hidden.
- Opening the chat with a welcome and a Start response button; ordinary input repeats the welcome.
- Completing the active response with Finish response, including after restarting an unfinished turn.
- Seeding messages and status from `instance.state.get()` in `onBeforeRender`.
- Updating separate React values with focused `instance.state.select()` calls.
- Reading partial content from the immutable public messages list.
- Recording submitted, streaming, and ready status changes without a live region.
- Stopping each selection when the host unmounts or replaces the chat.

## When to use this pattern

- You need to show a transcript summary or progress outside the chat.
- Your host uses React state and does not need another state library.
- You need a narrow view of chat state that updates during streaming.

## APIs and props demonstrated

| Symbol | Package / kind | Role in example |
| --- | --- | --- |
| `Chat` | `@carbon/ai-chat` component | Mounts the chat UI in the docked sidebar. |
| `chat-sidebar-layout.css` | `@carbon/ai-chat` stylesheet | Docks the chat to the side of the page. |
| `instance.state.get()` | `ChatInstance` method | Seeds messages and status. |
| `instance.state.select()` | `ChatInstance` method | Updates messages and status separately. |
| `PublicChatState.messages` | `@carbon/ai-chat` state field | Supplies the public transcript. |
| `PublicChatState.activeResponseId` | `@carbon/ai-chat` state field | Identifies the response for the host to complete. |
| `PublicChatState.status` | `@carbon/ai-chat` state field | Supplies the current conversation phase. |
| `instance.messaging.upsertMessage()` | `ChatInstance` method | Publishes partial and complete response snapshots. |
| `MessageState` | `@carbon/ai-chat` enum | Marks the response as streaming or complete. |

## Run it

Build the core packages first. From the repository root:

```bash
npm install
npm run aiChat:build
npm run start --workspace=@carbon/ai-chat-examples-react-watch-messages
```

See [../README.md](../README.md) for the full setup walkthrough.
