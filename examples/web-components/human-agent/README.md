# Human agent

Wires a mock service desk into `<cds-aichat-custom-element>` via `serviceDeskFactory`, showing how to hand off from bot to human and how to swap the factory reference when user data changes.

## What this example shows

- Providing a `serviceDeskFactory` that returns a `MockServiceDesk` instance capturing the current user snapshot.
- Triggering a factory rebuild when user data changes (a simulated login after 5 seconds) and calling out that this resets any active human-agent chat.
- Using `customSendMessage` to drive the bot side of the conversation and hand off to the service desk on cue.
- Explaining the trade-off between swapping factories dynamically and deferring render until user data is known.
- Reconnecting a live agent chat after a page reload: the page saves the state `persistedState.onStateChange` reports, including `humanAgentState`, and passes it back as `persistedState.initialState`.
- Giving the service desk its own state back after that reload: the desk saves the conversation ID and the current agent through `updatePersistedState`, and `reconnect` reads them from the factory's `persistedState`.

## When to use this pattern

- You need bot-to-human handoff through the Carbon AI Chat service-desk protocol.
- You are integrating with a service desk provider and want a reference `ServiceDesk` implementation.
- Your users reload the page during an agent chat and should land back in it.

## APIs and props demonstrated

| Symbol | Kind | Role in this example |
| --- | --- | --- |
| `<cds-aichat-custom-element>` | custom element | Mounts the chat UI. |
| `messaging.customSendMessage` | property | Mock backend that routes between bot replies and desk handoff. |
| `serviceDeskFactory` | property | Async factory returning a `MockServiceDesk`; rebuilt when user data changes. |
| `ServiceDeskFactoryParameters` | type | Parameters passed to each factory call, including the desk's saved `persistedState`. |
| `persistedState` | property | Boots from the saved state and reports each change, so an agent chat survives a reload. |
| `PersistableState` | type | The state the page saves and passes back. |
| `VERSION` | constant | Saved with the state, so a value another release saved is dropped. |

## Run it

**Prerequisite — build the core packages first.** Examples consume the built output of `@carbon/ai-chat-components` and `@carbon/ai-chat`; without this step the dev server will fail with missing-module errors. Rebuild whenever you change anything under `packages/`.

From the repository root:

```bash
npm install
npm run build --workspace=@carbon/ai-chat-components
npm run build --workspace=@carbon/ai-chat

npm run start --workspace=@carbon/ai-chat-examples-web-components-human-agent
```

See [../README.md](../README.md) for the full setup walkthrough.
